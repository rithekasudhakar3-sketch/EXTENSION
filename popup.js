const STORAGE_KEY = "questlog.todo.state.v1";
const MAX_LEVEL = 10;

const SIZE_REWARDS = {
  small: { xp: 10, coins: 4, label: "Small" },
  medium: { xp: 25, coins: 10, label: "Medium" },
  large: { xp: 50, coins: 22, label: "Large" }
};

const TYPE_LABELS = {
  daily: "Daily",
  side: "Side",
  main: "Main"
};

const ACHIEVEMENTS = [
  { id: "first", label: "First Win", test: (state) => state.completedCount >= 1 },
  { id: "ten", label: "10 Quests", test: (state) => state.completedCount >= 10 },
  { id: "rich", label: "Gem Pouch", test: (state) => state.coins >= 100 },
  { id: "hero", label: "Hero Path", test: (state) => state.level >= 5 }
];

const XP_TABLE = [0, 100, 230, 390, 580, 800, 1050, 1330, 1640, 1980];

const defaultState = {
  tasks: [],
  xp: 0,
  coins: 0,
  completedCount: 0,
  level: 1,
  lastCompletedAt: 0
};

const elements = {
  form: document.querySelector("#questForm"),
  taskInput: document.querySelector("#taskInput"),
  sizeSelect: document.querySelector("#sizeSelect"),
  typeSelect: document.querySelector("#typeSelect"),
  taskList: document.querySelector("#taskList"),
  emptyState: document.querySelector("#emptyState"),
  questCount: document.querySelector("#questCount"),
  badgeList: document.querySelector("#badgeList"),
  badgeCount: document.querySelector("#badgeCount"),
  levelBadge: document.querySelector("#levelBadge"),
  xpText: document.querySelector("#xpText"),
  xpBar: document.querySelector("#xpBar"),
  coinText: document.querySelector("#coinText"),
  rankText: document.querySelector("#rankText"),
  avatar: document.querySelector("#avatar"),
  moodLabel: document.querySelector("#moodLabel"),
  effectLayer: document.querySelector("#effectLayer"),
  levelModal: document.querySelector("#levelModal"),
  modalText: document.querySelector("#modalText"),
  modalClose: document.querySelector("#modalClose")
};

let state = loadState();

render();

elements.form.addEventListener("submit", (event) => {
  event.preventDefault();
  addTask();
});

elements.taskList.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;

  const item = button.closest(".task-item");
  if (!item) return;

  if (button.dataset.action === "complete") {
    completeTask(item.dataset.id, item);
  }

  if (button.dataset.action === "delete") {
    deleteTask(item.dataset.id);
  }
});

elements.modalClose.addEventListener("click", () => {
  elements.levelModal.classList.add("hidden");
});

function addTask() {
  const title = elements.taskInput.value.trim();
  if (!title) {
    elements.taskInput.focus();
    return;
  }

  state.tasks.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    title,
    size: elements.sizeSelect.value,
    type: elements.typeSelect.value,
    createdAt: Date.now()
  });

  elements.taskInput.value = "";
  saveState();
  render();
}

function completeTask(id, item) {
  const task = state.tasks.find((candidate) => candidate.id === id);
  if (!task || item.classList.contains("completed")) return;

  item.classList.add("completed");
  popRewardEffects(item);
  pulseAvatar();

  const oldLevel = state.level;
  const reward = SIZE_REWARDS[task.size];
  state.xp += reward.xp;
  state.coins += reward.coins;
  state.completedCount += 1;
  state.lastCompletedAt = Date.now();
  state.level = getLevelFromXp(state.xp);
  state.tasks = state.tasks.filter((candidate) => candidate.id !== id);

  saveState();

  window.setTimeout(() => {
    render();
    if (state.level > oldLevel) {
      showLevelModal(state.level);
    }
  }, 470);
}

function deleteTask(id) {
  state.tasks = state.tasks.filter((candidate) => candidate.id !== id);
  saveState();
  render();
}

function render() {
  renderStats();
  renderTasks();
  renderBadges();
}

function renderStats() {
  const level = state.level;
  const currentLevelXp = XP_TABLE[level - 1] ?? XP_TABLE[XP_TABLE.length - 1];
  const nextLevelXp = XP_TABLE[level] ?? currentLevelXp;
  const xpIntoLevel = Math.max(0, state.xp - currentLevelXp);
  const xpNeeded = Math.max(1, nextLevelXp - currentLevelXp);
  const percent = level >= MAX_LEVEL ? 100 : Math.min(100, Math.round((xpIntoLevel / xpNeeded) * 100));

  elements.levelBadge.textContent = `LV ${level}`;
  elements.xpText.textContent = level >= MAX_LEVEL
    ? `${state.xp} XP - Max Level`
    : `${xpIntoLevel} / ${xpNeeded} XP`;
  elements.xpBar.style.width = `${percent}%`;
  elements.coinText.textContent = state.coins;
  elements.rankText.textContent = getRank(level);

  elements.avatar.className = `pixel-hero level-${level}`;
  elements.avatar.setAttribute("aria-label", `Level ${level} ${getRank(level)}`);

  const recentlyCompleted = Date.now() - state.lastCompletedAt < 1000 * 60 * 8;
  elements.moodLabel.textContent = recentlyCompleted ? "Proud" : state.tasks.length ? "Focused" : "Ready";
}

function renderTasks() {
  elements.taskList.innerHTML = "";

  const activeCount = state.tasks.length;
  elements.questCount.textContent = `${activeCount} active`;
  elements.emptyState.classList.toggle("hidden", activeCount > 0);

  const fragment = document.createDocumentFragment();
  state.tasks.forEach((task) => {
    const item = document.createElement("li");
    item.className = `task-item ${task.type}`;
    item.dataset.id = task.id;

    const completeButton = document.createElement("button");
    completeButton.className = "complete-button";
    completeButton.type = "button";
    completeButton.dataset.action = "complete";
    completeButton.title = "Complete quest";
    completeButton.setAttribute("aria-label", `Complete ${task.title}`);

    const content = document.createElement("div");
    const title = document.createElement("span");
    title.className = "task-title";
    title.textContent = task.title;

    const meta = document.createElement("div");
    meta.className = "task-meta";
    meta.append(
      makeTag(TYPE_LABELS[task.type], "type"),
      makeTag(`${SIZE_REWARDS[task.size].label} +${SIZE_REWARDS[task.size].xp}XP`, `size-${task.size}`)
    );

    content.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "task-actions";
    const deleteButton = document.createElement("button");
    deleteButton.className = "icon-button";
    deleteButton.type = "button";
    deleteButton.dataset.action = "delete";
    deleteButton.title = "Delete quest";
    deleteButton.setAttribute("aria-label", `Delete ${task.title}`);
    deleteButton.textContent = "X";
    actions.append(deleteButton);

    item.append(completeButton, content, actions);
    fragment.append(item);
  });

  elements.taskList.append(fragment);
}

function renderBadges() {
  const unlocked = new Set(getUnlockedAchievements(state).map((badge) => badge.id));
  elements.badgeCount.textContent = `${unlocked.size} / ${ACHIEVEMENTS.length}`;
  elements.badgeList.innerHTML = "";

  ACHIEVEMENTS.forEach((achievement) => {
    const badge = document.createElement("div");
    badge.className = `badge ${unlocked.has(achievement.id) ? "unlocked" : ""}`;
    badge.title = unlocked.has(achievement.id) ? "Unlocked" : "Locked";

    const icon = document.createElement("div");
    icon.className = "badge-icon";

    const label = document.createElement("span");
    label.textContent = achievement.label;

    badge.append(icon, label);
    elements.badgeList.append(badge);
  });
}

function makeTag(text, modifier) {
  const tag = document.createElement("span");
  tag.className = `tag ${modifier}`;
  tag.textContent = text;
  return tag;
}

function getUnlockedAchievements(currentState) {
  return ACHIEVEMENTS.filter((achievement) => achievement.test(currentState));
}

function getLevelFromXp(xp) {
  let level = 1;
  for (let index = 0; index < XP_TABLE.length; index += 1) {
    if (xp >= XP_TABLE[index]) {
      level = index + 1;
    }
  }
  return Math.min(level, MAX_LEVEL);
}

function getRank(level) {
  if (level >= 9) return "Legend";
  if (level >= 7) return "Champion";
  if (level >= 5) return "Knight";
  if (level >= 3) return "Squire";
  return "Novice";
}

function popRewardEffects(item) {
  const rect = item.getBoundingClientRect();
  const centerX = rect.left + rect.width * 0.72;
  const centerY = rect.top + rect.height * 0.42;

  for (let index = 0; index < 5; index += 1) {
    const coin = document.createElement("span");
    coin.className = index % 2 === 0 ? "float-coin" : "sparkle";
    coin.style.left = `${centerX + (index - 2) * 18}px`;
    coin.style.top = `${centerY + (index % 2) * 10}px`;
    coin.style.animationDelay = `${index * 45}ms`;
    elements.effectLayer.append(coin);
    window.setTimeout(() => coin.remove(), 900);
  }
}

function pulseAvatar() {
  elements.avatar.classList.add("happy");
  window.setTimeout(() => elements.avatar.classList.remove("happy"), 650);
}

function showLevelModal(level) {
  elements.modalText.textContent = `You reached Level ${level}. Your hero has grown stronger.`;
  elements.levelModal.classList.remove("hidden");
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== "object") return { ...defaultState };

    const normalized = {
      ...defaultState,
      ...saved,
      tasks: Array.isArray(saved.tasks) ? saved.tasks : []
    };
    normalized.level = getLevelFromXp(normalized.xp);
    return normalized;
  } catch (error) {
    return { ...defaultState };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
