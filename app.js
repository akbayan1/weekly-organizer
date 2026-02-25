// ===== Константы и утилиты =====
const STORAGE_KEY = "weeklyBoardOrganizer_v7_responsive";
const PROFILE_KEY = "weeklyProfiles_v1";

let currentProfile = "_default";

const monthNames = [
  "Январь","Февраль","Март","Апрель","Май","Июнь",
  "Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"
];

const COLS = [
  { key:"analysis", label:"Анализ" },
  { key:"org",     label:"Орг. часть" },
  { key:"current", label:"Текущие" },
];

const weekShort = ["Пн","Вт","Ср","Чт","Пт","Сб","Вс"];

function pad2(n){ return String(n).padStart(2,"0"); }
function daysInMonth(y,m){ return new Date(y,m+1,0).getDate(); }
function monthKey(y,m){ return `${y}-${pad2(m+1)}`; }
function ymd(d){ return `${d.getFullYear()}-${pad2(d.getMonth()+1)}-${pad2(d.getDate())}`; }
function dowMonFirst(dateObj){ return (dateObj.getDay()+6)%7; }
function startOfWeekMon(dateObj){
  const d=new Date(dateObj.getFullYear(),dateObj.getMonth(),dateObj.getDate());
  const shift=dowMonFirst(d);
  d.setDate(d.getDate()-shift);
  d.setHours(0,0,0,0);
  return d;
}

// ===== Профили =====
function loadProfiles(){
  try{
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? JSON.parse(raw) : ["_default"];
  }catch{
    return ["_default"];
  }
}
function saveProfiles(list){
  localStorage.setItem(PROFILE_KEY, JSON.stringify(list));
}
let profiles = loadProfiles();

// ===== Хранилище для конкретного профиля =====
function loadStoreFor(profile){
  try{
    const raw = localStorage.getItem(STORAGE_KEY + "_" + profile);
    return raw
      ? JSON.parse(raw)
      : {selected:null,months:{},weekStart:null,viewMode:null,showOnly:false};
  }catch{
    return {selected:null,months:{},weekStart:null,viewMode:null,showOnly:false};
  }
}

let store = loadStoreFor(currentProfile);

function saveNow(){
  localStorage.setItem(STORAGE_KEY + "_" + currentProfile, JSON.stringify(store));
}

// "дебаунс" сохранения (чтобы не писать каждую букву)
let saveTimer;
function scheduleSave(){
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 500);
}

// ===== DOM ссылки =====
const monthSelect      = document.getElementById("monthSelect");
const yearSelect       = document.getElementById("yearSelect");
const boardEl          = document.getElementById("board");
const mode7Btn         = document.getElementById("mode7");
const mode3Btn         = document.getElementById("mode3");
const weekTitleRange   = document.getElementById("weekTitleRange");
const weekTitleSub     = document.getElementById("weekTitleSub");
const showOnlyCheckbox = document.getElementById("showOnlyActive");
const profileSelect    = document.getElementById("profileSelect");

const today = new Date();
const todayStr = ymd(today);

// ===== Работа с месяцами / задачами =====
function ensureMonthExists(year,monthIndex){
  const key = monthKey(year,monthIndex);
  const total = daysInMonth(year,monthIndex);

  if(!store.months[key]){
    const tasksByDay = {};
    for(let d=1; d<=total; d++){
      tasksByDay[String(d)] = {analysis:[],org:[],current:[]};
    }
    store.months[key] = {tasksByDay};
    saveNow();
  }else{
    const md = store.months[key];
    md.tasksByDay ??= {};
    for(let d=1; d<=total; d++){
      const k = String(d);
      md.tasksByDay[k] ??= {analysis:[],org:[],current:[]};
      for(const c of COLS) md.tasksByDay[k][c.key] ??= [];
    }
    saveNow();
  }
  return store.months[key];
}

function getDayBucket(dateObj){
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth();
  const d = dateObj.getDate();
  const md = ensureMonthExists(y,m);
  return md.tasksByDay[String(d)];
}

// ===== Выбор месяца/года =====
function ensureSelectedExists(){
  if(!store.selected){
    const now = new Date();
    store.selected = {year: now.getFullYear(), month: now.getMonth()};
    saveNow();
  }
}

function syncSelectsFromStore(){
  ensureSelectedExists();
  yearSelect.value  = String(store.selected.year);
  monthSelect.value = String(store.selected.month);
}

function initSelects(){
  // месяца
  monthSelect.innerHTML = monthNames.map((m,i)=>`<option value="${i}">${m}</option>`).join("");

  // годы
  const now = new Date();
  const start = now.getFullYear() - 5;
  const end   = now.getFullYear() + 10;
  let opts = "";
  for(let y=start; y<=end; y++) opts += `<option value="${y}">${y}</option>`;
  yearSelect.innerHTML = opts;

  syncSelectsFromStore();

  monthSelect.addEventListener("change", onMonthYearChange);
  yearSelect.addEventListener("change", onMonthYearChange);

  showOnlyCheckbox.checked = !!store.showOnly;
  showOnlyCheckbox.addEventListener("change", ()=>{
    store.showOnly = showOnlyCheckbox.checked;
    saveNow();
    renderAll();
  });
}

function onMonthYearChange(){
  store.selected = {
    year: Number(yearSelect.value),
    month: Number(monthSelect.value)
  };
  saveNow();
  const first = new Date(store.selected.year, store.selected.month, 1);
  store.weekStart = ymd(startOfWeekMon(first));
  saveNow();
  renderAll();
}

// ===== Профили (UI) =====
function initProfiles(){
  if(!profiles.length){
    profiles = ["_default"];
    saveProfiles(profiles);
  }

  profileSelect.innerHTML = profiles.map(name=>{
    const label = (name === "_default") ? "По умолчанию" : name;
    const value = name;
    const selected = (value === currentProfile) ? "selected" : "";
    return `<option value="${value}" ${selected}>${label}</option>`;
  }).join("");

  profileSelect.addEventListener("change", ()=>{
    currentProfile = profileSelect.value;
    store = loadStoreFor(currentProfile);

    syncSelectsFromStore();

    showOnlyCheckbox.checked = !!store.showOnly;

    if(!store.weekStart){
      const now = new Date();
      store.weekStart = ymd(startOfWeekMon(now));
      saveNow();
    }
    if(!store.viewMode){
      store.viewMode = autoViewMode();
      saveNow();
    }

    renderAll();
  });
}

function addProfile(){
  const name = prompt("Название нового профиля (например: Алима, Учёба, Работа):");
  if(!name) return;

  if(profiles.includes(name)){
    alert("Профиль с таким названием уже есть.");
    return;
  }

  profiles.push(name);
  saveProfiles(profiles);

  currentProfile = name;
  store = loadStoreFor(currentProfile);

  ensureSelectedExists();
  if(!store.weekStart){
    const now = new Date();
    store.weekStart = ymd(startOfWeekMon(now));
  }
  if(!store.viewMode){
    store.viewMode = autoViewMode();
  }
  saveNow();

  initProfiles();
  syncSelectsFromStore();
  showOnlyCheckbox.checked = !!store.showOnly;
  renderAll();
}
window.addProfile = addProfile;

// удаление профиля
function deleteProfile(){
  // Нельзя удалять базовый профиль
  if (currentProfile === "_default") {
    alert("Профиль «По умолчанию» удалить нельзя.");
    return;
  }

  const name = currentProfile;
  if (!confirm(`Удалить профиль «${name}» со всеми его задачами?`)) return;

  // Удаляем из списка профилей
  profiles = profiles.filter(p => p !== name);
  saveProfiles(profiles);

  // Удаляем данные профиля из localStorage
  localStorage.removeItem(STORAGE_KEY + "_" + name);

  // Переключаемся на первый оставшийся профиль
  currentProfile = profiles[0] || "_default";
  store = loadStoreFor(currentProfile);

  ensureSelectedExists();
  if (!store.weekStart) {
    const now = new Date();
    store.weekStart = ymd(startOfWeekMon(now));
  }
  if (!store.viewMode) {
    store.viewMode = autoViewMode();
  }
  saveNow();

  initProfiles();
  syncSelectsFromStore();
  showOnlyCheckbox.checked = !!store.showOnly;
  renderAll();
}
window.deleteProfile = deleteProfile;

// ===== Недели: текущая, листание, сегодня =====
function getWeekStart(){
  if(!store.weekStart){
    const now = new Date();
    store.weekStart = ymd(startOfWeekMon(now));
    saveNow();
  }
  const [Y,M,D] = store.weekStart.split("-").map(Number);
  return new Date(Y, M-1, D);
}
function setWeekStart(dMon){
  store.weekStart = ymd(dMon);
  saveNow();
}

function prevWeek(){
  const ws = getWeekStart();
  ws.setDate(ws.getDate() - 7);
  setWeekStart(ws);
  renderAll();
}
function nextWeek(){
  const ws = getWeekStart();
  ws.setDate(ws.getDate() + 7);
  setWeekStart(ws);
  renderAll();
}
function goToToday(){
  const now = new Date();
  store.weekStart = ymd(startOfWeekMon(now));
  saveNow();
  renderAll();
}

window.prevWeek = prevWeek;
window.nextWeek = nextWeek;
window.goToToday = goToToday;

// ===== Режимы 7 / 3 дня =====
function autoViewMode(){
  // до 1400px ширины — по умолчанию 3 дня
  return (window.innerWidth < 1400) ? 3 : 7;
}
function setViewMode(n){
  store.viewMode = n;
  saveNow();
  renderAll();
}
window.setViewMode = setViewMode;

function applyViewModeButtons(n){
  mode7Btn.classList.toggle("active", n === 7);
  mode3Btn.classList.toggle("active", n === 3);
}

function pickThreeDays(fullWeek){
  const todayYMD = todayStr;
  let idxToday = fullWeek.findIndex(d => ymd(d) === todayYMD);
  if(idxToday === -1) return fullWeek.slice(0,3);
  let start = idxToday - 1;
  if(start < 0) start = 0;
  if(start + 3 > 7) start = 7 - 3;
  return fullWeek.slice(start, start + 3);
}

// ===== Рендер всей доски =====
function renderAll(){
  ensureSelectedExists();
  syncSelectsFromStore();

  let viewMode = store.viewMode || autoViewMode();
  if(window.innerWidth < 1400 && viewMode === 7){
    viewMode = 3;
  }
  store.viewMode = viewMode;
  saveNow();
  applyViewModeButtons(viewMode);

  const ws = getWeekStart();
  const fullWeek = [];
  for(let i=0;i<7;i++){
    const d = new Date(ws);
    d.setDate(ws.getDate()+i);
    fullWeek.push(d);
  }

  let days = fullWeek;
  if(viewMode === 3){
    days = pickThreeDays(fullWeek);
  }

  const we = fullWeek[6];
  weekTitleRange.textContent =
    `Неделя: ${ws.getDate()} ${monthNames[ws.getMonth()]} — ${we.getDate()} ${monthNames[we.getMonth()]} ${we.getFullYear()}`;

  const inThisWeek = fullWeek.some(d => ymd(d) === todayStr);
  weekTitleSub.textContent = inThisWeek
    ? "Сегодня подсвечен. В режиме 3 дня окно крутится вокруг него."
    : "Сегодня вне этой недели — можно листать стрелками.";

  const leftW = (window.innerWidth < 520) ? 150 : 180;
  boardEl.style.gridTemplateColumns = `${leftW}px repeat(${days.length}, minmax(180px, 1fr))`;

  renderBoard(days, fullWeek);
}

function renderBoard(days,fullWeek){
  boardEl.innerHTML = "";

  // угол
  const corner = document.createElement("div");
  corner.className = "corner stickyLeft stickyTop stickyCorner";
  corner.innerHTML = `<div>Категории</div><small>ПН–ВС</small>`;
  boardEl.appendChild(corner);

  // верхние заголовки дней
  for(const d of days){
    const idx = dowMonFirst(d);
    const isToday = ymd(d) === todayStr;
    const head = document.createElement("div");
    head.className = "cell stickyTop" + (isToday ? " todayCell" : "");
    head.innerHTML = `
      <div class="dayHead">
        <div class="dayHeadMain">
          <span class="dow">${weekShort[idx]}</span>
          <span class="num">${d.getDate()}</span>
          <span class="mon">${monthNames[d.getMonth()]}</span>
        </div>
        ${isToday ? '<span class="tagToday">сегодня</span>' : ""}
      </div>
    `;
    boardEl.appendChild(head);
  }

  // строки категорий
  for(const col of COLS){
    const cat = document.createElement("div");
    cat.className = "cell stickyLeft";
    const weekCount = countTasks(col.key, fullWeek);
    cat.innerHTML = `<div class="catHead"><span>${col.label}</span><span class="badge">${weekCount}</span></div>`;
    boardEl.appendChild(cat);

    for(const dateObj of days){
      const isToday = ymd(dateObj) === todayStr;
      const cell = document.createElement("div");
      cell.className = "cell" + (isToday ? " todayCell" : "");

      const tasksWrap = document.createElement("div");
      tasksWrap.className = "tasks";

      renderTasksInto(dateObj, col.key, tasksWrap);

      const footer = document.createElement("div");
      footer.className = "cellFooter";
      footer.innerHTML = `
        <button class="btn" type="button"><span class="plus">＋</span>Добавить</button>
        <button class="btn" type="button">Очистить выполн.</button>
      `;
      const [addBtn, clearBtn] = footer.querySelectorAll("button");
      addBtn.addEventListener("click", ()=>addTaskForDate(dateObj,col.key));
      clearBtn.addEventListener("click", ()=>clearDoneForDate(dateObj,col.key));

      cell.appendChild(tasksWrap);
      cell.appendChild(footer);
      boardEl.appendChild(cell);
    }
  }
}

// Отрисовка задач в одну ячейку
function renderTasksInto(dateObj,colKey,container){
  container.innerHTML = "";
  const bucket = getDayBucket(dateObj);
  const arr = bucket[colKey];
  const arrToShow = store.showOnly ? arr.filter(t=>!t.done) : arr;

  if(arrToShow.length === 0){
    if(arr.length === 0){
      const empty = document.createElement("div");
      empty.className = "emptyHint";
      empty.textContent = "Пока нет задач. Нажми «+ Добавить», чтобы запланировать.";
      container.appendChild(empty);
    }else{
      const done = document.createElement("div");
      done.className = "allDone";
      done.textContent = "Все задачи по этой категории выполнены 🎉";
      container.appendChild(done);
    }
    return;
  }

  arrToShow.forEach(t=>{
    const realIdx = arr.indexOf(t);
    container.appendChild(createTaskElement(dateObj,colKey,realIdx,t));
  });
}

// авто-рост textarea
function autoGrow(ta){
  ta.style.height = "auto";
  ta.style.height = ta.scrollHeight + "px";
}

// Создание DOM-элемента задачи
function createTaskElement(dateObj,colKey,idx,task){
  const row = document.createElement("div");
  row.className = "task";
  row.innerHTML = `
    <input type="checkbox" ${task.done ? "checked" : ""} aria-label="Выполнено">
    <textarea placeholder="Новая задача…"></textarea>
    <button class="del" type="button" title="Удалить">✕</button>
  `;

  const cb  = row.querySelector('input[type="checkbox"]');
  const ta  = row.querySelector("textarea");
  const del = row.querySelector(".del");

  ta.value = task.text || "";
  autoGrow(ta);

  cb.addEventListener("change", ()=>{
    const bucket = getDayBucket(dateObj);
    bucket[colKey][idx].done = cb.checked;
    scheduleSave();

    if(store.showOnly){
      renderAll();
    }
  });

  ta.addEventListener("input", ()=>{
    const bucket = getDayBucket(dateObj);
    bucket[colKey][idx].text = ta.value;
    autoGrow(ta);
    scheduleSave();
  });

  del.addEventListener("click", ()=>{
    const bucket = getDayBucket(dateObj);
    bucket[colKey].splice(idx,1);
    saveNow();
    renderAll();
  });

  return row;
}

// ===== Операции с задачами =====
function addTaskForDate(dateObj,colKey){
  const bucket = getDayBucket(dateObj);
  bucket[colKey].push({text:"",done:false});
  saveNow();
  renderAll();
}

function clearDoneForDate(dateObj,colKey){
  const y = dateObj.getFullYear();
  const m = dateObj.getMonth();
  const d = dateObj.getDate();
  const md = ensureMonthExists(y,m);
  md.tasksByDay[String(d)][colKey] =
    md.tasksByDay[String(d)][colKey].filter(t=>!t.done);
  saveNow();
  renderAll();
}

function countTasks(colKey,days){
  let total = 0;
  for(const d of days){
    total += getDayBucket(d)[colKey].length;
  }
  return total;
}

// ===== Сброс данных ТОЛЬКО текущего профиля =====
function resetAll(){
  if(confirm("Точно удалить все данные только для текущего профиля?")){
    localStorage.removeItem(STORAGE_KEY + "_" + currentProfile);
    store = loadStoreFor(currentProfile);
    ensureSelectedExists();
    saveNow();
    renderAll();
  }
}
window.resetAll = resetAll;

// ===== Старт =====
initSelects();
initProfiles();

if(!store.weekStart){
  const now = new Date();
  store.weekStart = ymd(startOfWeekMon(now));
  saveNow();
}
if(!store.viewMode){
  store.viewMode = autoViewMode();
  saveNow();
}

window.addEventListener("resize", renderAll);

renderAll();