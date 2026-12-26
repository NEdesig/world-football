const COLORS = {
  team: {
    name: "WORLD TEAM",
    subtitle: "THE HIGHEST DIVISION",
    color: "#00A6B8",
    groups: ["A1", "A2"]
  },
  challenge: {
    name: "WORLD CHALLENGE",
    subtitle: "THE SECOND DIVISION",
    color: "#008B70",
    groups: ["B1", "B2"]
  },
  development: {
    name: "WORLD DEVELOPMENT",
    subtitle: "THE THIRD DIVISION",
    color: "#D52B45",
    groups: ["V1", "V2"]
  }
};

let data = { teams: {}, matches: [] };
let league = "team";
let group = "A1";

async function loadData() {
  try {
    const response = await fetch("data/teams.json");
    if (response.ok) data = await response.json();
  } catch (e) {
    console.log("Используются локальные данные");
  }

  try {
    const local = localStorage.getItem("worldFootball");
    if (local) data = JSON.parse(local);
  } catch (e) {
    console.error("Ошибка чтения данных", e);
  }

  data.teams ||= {};
  data.matches ||= [];

  ["A1", "A2", "B1", "B2", "V1", "V2"].forEach(g => {
    data.teams[g] ||= [];
  });

  render();
}

function teamById(id) {
  for (const teams of Object.values(data.teams)) {
    const found = teams.find(t => t.id === id);
    if (found) return found;
  }
  return null;
}

function teamLogo(team) {
  if (team?.logo) {
    return `<img class="team-logo" src="${escapeAttr(team.logo)}" alt="" onerror="this.style.display='none'">`;
  }
  return `<span class="team-placeholder">${escapeHTML((team?.name || "?").slice(0, 2).toUpperCase())}</span>`;
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function escapeAttr(value) {
  return escapeHTML(value);
}

function render() {
  const config = COLORS[league];

  document.documentElement.style.setProperty("--accent", config.color);
  document.getElementById("leagueTitle").textContent = config.name;
  document.getElementById("leagueSubtitle").textContent = config.subtitle;
  document.getElementById("tableLeague").textContent = config.name;
  document.getElementById("tableGroup").textContent = "GROUP " + group;

  document.querySelectorAll(".league-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.league === league);
  });

  renderGroups(config.groups);
  renderTable();
  renderMatches();
}

function renderGroups(groups) {
  const nav = document.getElementById("groupNav");

  nav.innerHTML = groups.map(g => `
    <button class="group-btn ${group === g ? "active" : ""}"
      data-group="${g}">GROUP ${g}</button>
  `).join("");

  nav.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      group = btn.dataset.group;
      render();
    });
  });
}

function getStandings() {
  const teams = data.teams[group] || [];

  const table = teams.map(team => ({
    ...team, played: 0, wins: 0, draws: 0,
    losses: 0, gf: 0, ga: 0, points: 0
  }));

  const completed = data.matches.filter(m =>
    m.group === group &&
    m.homeScore !== null &&
    m.awayScore !== null
  );

  completed.forEach(match => {
    const home = table.find(t => t.id === match.home);
    const away = table.find(t => t.id === match.away);

    if (!home || !away) return;

    const h = Number(match.homeScore);
    const a = Number(match.awayScore);

    home.played++;
    away.played++;

    home.gf += h;
    home.ga += a;
    away.gf += a;
    away.ga += h;

    if (h > a) {
      home.wins++;
      away.losses++;
      home.points += 3;
    } else if (h < a) {
      away.wins++;
      home.losses++;
      away.points += 3;
    } else {
      home.draws++;
      away.draws++;
      home.points++;
      away.points++;
    }
  });

  return table.sort((a, b) =>
    b.points - a.points ||
    (b.gf - b.ga) - (a.gf - a.ga) ||
    b.gf - a.gf ||
    a.name.localeCompare(b.name)
  );
}

function renderTable() {
  const table = getStandings();
  const body = document.getElementById("standings");

  if (!table.length) {
    body.innerHTML = `<tr><td colspan="8" class="empty">КОМАНДЫ ПОКА НЕ ДОБАВЛЕНЫ</td></tr>`;
    return;
  }

  body.innerHTML = table.map((t, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>
        <div class="team-cell">
          ${teamLogo(t)}
          <span>${escapeHTML(t.name)}</span>
        </div>
      </td>
      <td>${t.played}</td>
      <td>${t.wins}</td>
      <td>${t.draws}</td>
      <td>${t.losses}</td>
      <td>${t.gf}:${t.ga}</td>
      <td class="points">${t.points}</td>
    </tr>
  `).join("");
}

function renderMatches() {
  const matches = data.matches.filter(m => m.group === group);
  const container = document.getElementById("matches");

  if (!matches.length) {
    container.innerHTML = `<div class="empty">РАСПИСАНИЕ ПОКА НЕ СОЗДАНО</div>`;
    return;
  }

  const rounds = {};

  matches.forEach(m => {
    rounds[m.round] ||= [];
    rounds[m.round].push(m);
  });

  container.innerHTML = Object.keys(rounds)
    .sort((a, b) => Number(a) - Number(b))
    .map(round => `
      <div class="round">
        <div class="round-heading">
          <span>ТУР ${round}</span>
          <span>${formatDate(rounds[round][0].date)}</span>
        </div>

        ${rounds[round].map(m => {
          const home = teamById(m.home);
          const away = teamById(m.away);

          if (!home || !away) return "";

          const score = m.homeScore !== null && m.awayScore !== null
            ? `${m.homeScore} : ${m.awayScore}`
            : "VS";

          return `
            <div class="match">
              <div class="match-team">
                ${teamLogo(home)}
                <span>${escapeHTML(home.name)}</span>
              </div>

              <div>
                <div class="match-score">${score}</div>
                <div class="match-date">${escapeHTML(m.time || "18:00")}</div>
              </div>

              <div class="match-team">
                <span>${escapeHTML(away.name)}</span>
                ${teamLogo(away)}
              </div>
            </div>
          `;
        }).join("")}
      </div>
    `).join("");
}

function formatDate(value) {
  if (!value) return "";
  return new Date(value + "T12:00:00").toLocaleDateString("ru-RU", {
    day: "2-digit", month: "2-digit", year: "numeric"
  });
}

document.querySelectorAll(".league-btn").forEach(btn => {
  btn.addEventListener("click", () => {
    league = btn.dataset.league;
    group = COLORS[league].groups[0];
    render();
  });
});

document.getElementById("saveImage").addEventListener("click", async () => {
  const element = document.getElementById("tableCapture");
  const button = document.getElementById("saveImage");

  button.disabled = true;
  button.textContent = "ПОДГОТОВКА...";

  try {
    const canvas = await html2canvas(element, {
      backgroundColor: "#111A29",
      scale: 3,
      useCORS: true
    });

    const link = document.createElement("a");
    link.download = `world-${group}-standings.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (e) {
    alert("Не удалось создать изображение. Проверь доступность логотипов.");
  }

  button.disabled = false;
  button.textContent = "↓ PNG";
});

loadData();
