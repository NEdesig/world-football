let data = { teams: {}, matches: [] };

const GROUPS = ["A1", "A2", "B1", "B2", "V1", "V2"];

async function init() {
  try {
    const response = await fetch("data/teams.json");
    if (response.ok) data = await response.json();
  } catch (e) {
    console.log("Базовый файл недоступен");
  }

  try {
    const local = localStorage.getItem("worldFootball");
    if (local) data = JSON.parse(local);
  } catch (e) {
    console.error(e);
  }

  data.teams ||= {};
  data.matches ||= [];

  GROUPS.forEach(g => data.teams[g] ||= []);

  renderTeams();
  renderResults();
}

function save() {
  localStorage.setItem("worldFootball", JSON.stringify(data));
}

function uid() {
  return crypto.randomUUID
    ? crypto.randomUUID()
    : Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function renderTeams() {
  const group = document.getElementById("teamGroup").value;
  const list = document.getElementById("teamList");
  const teams = data.teams[group] || [];

  if (!teams.length) {
    list.innerHTML = `<div class="empty">В ЭТОЙ ГРУППЕ ПОКА НЕТ КОМАНД</div>`;
    return;
  }

  list.innerHTML = teams.map(t => `
    <div class="admin-item">
      <span>${safe(t.name)}</span>
      <button data-delete="${safe(t.id)}">УДАЛИТЬ ×</button>
    </div>
  `).join("");

  list.querySelectorAll("[data-delete]").forEach(btn => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.delete;

      if (!confirm("Удалить команду и её матчи?")) return;

      data.teams[group] = data.teams[group].filter(t => t.id !== id);
      data.matches = data.matches.filter(m =>
        m.home !== id && m.away !== id
      );

      save();
      renderTeams();
      renderResults();
    });
  });
}

document.getElementById("teamGroup").addEventListener("change", renderTeams);

document.getElementById("addTeam").addEventListener("click", () => {
  const group = document.getElementById("teamGroup").value;
  const name = document.getElementById("teamName").value.trim();
  const logo = document.getElementById("teamLogo").value.trim();

  if (!name) {
    alert("Введи название команды.");
    return;
  }

  data.teams[group].push({
    id: uid(),
    name,
    logo
  });

  document.getElementById("teamName").value = "";
  document.getElementById("teamLogo").value = "";

  save();
  renderTeams();

  alert("Команда добавлена!");
});

function addDays(date, days) {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Круговая система: каждый играет с каждым один раз.
function createRounds(teams) {
  const list = [...teams];

  if (list.length < 2) {
    throw new Error("Для создания расписания нужно минимум две команды.");
  }

  if (list.length % 2 !== 0) list.push(null);

  const rounds = [];
  const count = list.length;

  for (let r = 0; r < count - 1; r++) {
    const games = [];

    for (let i = 0; i < count / 2; i++) {
      const home = list[i];
      const away = list[count - 1 - i];

      if (home && away) {
        games.push({
          home: home.id,
          away: away.id
        });
      }
    }

    rounds.push(games);

    const fixed = list[0];
    const rotating = list.slice(1);

    rotating.unshift(rotating.pop());

    list.splice(0, list.length, fixed, ...rotating);
  }

  return rounds;
}

document.getElementById("generateSchedule").addEventListener("click", () => {
  const group = document.getElementById("scheduleGroup").value;
  const start = document.getElementById("startDate").value;
  const interval = Number(document.getElementById("interval").value);
  const time = document.getElementById("matchTime").value || "18:00";

  const teams = data.teams[group] || [];

  if (!start) {
    alert("Выбери дату первого тура.");
    return;
  }

  if (!Number.isInteger(interval) || interval < 1) {
    alert("Промежуток должен быть не меньше одного дня.");
    return;
  }

  if (teams.length < 2) {
    alert("Добавь минимум две команды.");
    return;
  }

  if (!confirm(
    `Создать расписание для группы ${group}?\n` +
    `Количество команд: ${teams.length}.\n` +
    `Предыдущие матчи этой группы будут заменены.`
  )) return;

  const rounds = createRounds(teams);

  // Удаляем только старые матчи выбранной группы.
  data.matches = data.matches.filter(m => m.group !== group);

  rounds.forEach((games, index) => {
    const date = addDays(start, index * interval);

    games.forEach(game => {
      data.matches.push({
        id: uid(),
        group,
        round: index + 1,
        date,
        time,
        home: game.home,
        away: game.away,
        homeScore: null,
        awayScore: null
      });
    });
  });

  save();
  renderResults();

  alert(`Расписание создано!\nКоличество туров: ${rounds.length}.`);
});

document.getElementById("resultGroup").addEventListener("change", renderResults);

function findTeam(id) {
  for (const group of GROUPS) {
    const team = data.teams[group].find(t => t.id === id);
    if (team) return team;
  }
  return null;
}

function renderResults() {
  const group = document.getElementById("resultGroup").value;
  const list = document.getElementById("resultList");

  const matches = data.matches
    .filter(m => m.group === group)
    .sort((a, b) => a.round - b.round || a.date.localeCompare(b.date));

  if (!matches.length) {
    list.innerHTML = `<div class="empty">МАТЧИ НЕ НАЙДЕНЫ</div>`;
    return;
  }

  list.innerHTML = matches.map(m => {
    const home = findTeam(m.home);
    const away = findTeam(m.away);

    if (!home || !away) return "";

    return `
      <div class="admin-item" style="display:block">
        <div style="color:var(--accent);font-weight:800;margin-bottom:12px">
          ТУР ${m.round} · ${safe(m.date)}
        </div>

        <div class="score-edit">
          <span>${safe(home.name)}</span>
          <input type="number" min="0" data-score="home" data-id="${safe(m.id)}"
            value="${m.homeScore ?? ""}" placeholder="-">
          <span>:</span>
          <input type="number" min="0" data-score="away" data-id="${safe(m.id)}"
            value="${m.awayScore ?? ""}" placeholder="-">
          <span>${safe(away.name)}</span>
        </div>
      </div>
    `;
  }).join("");

  const saveButton = document.createElement("button");
  saveButton.className = "primary-btn";
  saveButton.textContent = "СОХРАНИТЬ РЕЗУЛЬТАТЫ";
  saveButton.addEventListener("click", saveResults);

  list.appendChild(saveButton);
}

function saveResults() {
  const inputs = document.querySelectorAll("[data-score]");

  const values = {};

  for (const input of inputs) {
    const id = input.dataset.id;
    const side = input.dataset.score;
    const raw = input.value.trim();

    if (raw !== "" && (!Number.isInteger(Number(raw)) || Number(raw) < 0)) {
      alert("Счёт должен быть целым неотрицательным числом.");
      return;
    }

    values[id] ||= {};
    values[id][side] = raw === "" ? null : Number(raw);
  }

  data.matches.forEach(match => {
    if (values[match.id]) {
      match.homeScore = values[match.id].home;
      match.awayScore = values[match.id].away;
    }
  });

  save();
  renderResults();

  alert("Результаты сохранены!");
}

// Экспорт всего проекта в JSON.
document.getElementById("exportData").addEventListener("click", () => {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "teams.json";
  link.click();

  URL.revokeObjectURL(url);
});

// Импорт JSON.
document.getElementById("importData").addEventListener("change", event => {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);

      if (!imported.teams || !Array.isArray(imported.matches)) {
        throw new Error("Неверная структура файла.");
      }

      GROUPS.forEach(g => {
        if (!Array.isArray(imported.teams[g])) {
          throw new Error(`Отсутствует группа ${g}.`);
        }
      });

      data = imported;
      save();
      renderTeams();
      renderResults();

      alert("Данные успешно загружены!");
    } catch (e) {
      alert("Ошибка импорта: " + e.message);
    }

    event.target.value = "";
  };

  reader.readAsText(file);
});

// Сброс локальных данных.
document.getElementById("resetData").addEventListener("click", () => {
  if (!confirm("Удалить все локальные изменения?")) return;

  localStorage.removeItem("worldFootball");
  location.reload();
});

init();
