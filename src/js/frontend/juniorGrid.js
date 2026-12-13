// F2 / F3 view of the Transfers page: the same team cards as F1, filled with the junior grid.
import interact from 'interactjs';
import { Command } from "../backend/command.js";
import { combined_dict, logos_disc, team_dict, f2_teams, f3_teams } from "./config";
import { format_name } from "./transfers";

const transfersPage = document.getElementById("driver_transfers");
const f1Layout = document.getElementById("transfersMainLayout");
const juniorLayout = document.getElementById("juniorTransfersLayout");
const gridDiv = document.getElementById("juniorGrid");
const poolDiv = document.getElementById("juniorPool");
const seriesDropdown = document.getElementById("transfersSeriesDropdown");
const nameFilter = document.getElementById("juniorNameFilter");
const clearFilterIcon = document.querySelector("#juniorFilterContainer .bi-x");
const lineupsView = document.getElementById("lineupsView");
const lineupsViewButton = document.getElementById("lineupsViewButton");
const contractModal = document.getElementById("contractModal");

const SERIES_HEIGHTS = { 11: "720.5px" };

let activeFormula = 1;
let lastGrid = null;

export function getActiveFormula() {
    return activeFormula;
}

function juniorTeamName(teamID) {
    return String(combined_dict[teamID] || "").replace(/\s*\(F[23]\)\s*$/, "");
}

function driverFullName(driver) {
    return `${driver.firstName} ${driver.lastName}`.trim();
}

function setSeries(formula) {
    formula = Number(formula) || 1;
    activeFormula = formula;
    seriesDropdown.dataset.value = String(formula);
    seriesDropdown.querySelector(".dropdown-label").textContent = `F${formula}`;

    const junior = formula !== 1;
    transfersPage.classList.toggle("junior-mode", junior);
    if (junior && lineupsView && !lineupsView.classList.contains("d-none")) {
        lineupsViewButton?.click();
    }
    f1Layout.classList.toggle("d-none", junior);
    juniorLayout.classList.toggle("d-none", !junior);

    if (junior) {
        gridDiv.innerHTML = "";
        poolDiv.innerHTML = "";
        new Command("juniorGridRequest", { formula }).execute();
    }
}

document.querySelectorAll("#transfersSeriesMenu a").forEach((item) => {
    item.addEventListener("click", () => setSeries(item.dataset.value));
});

/** Back to the F1 grid, e.g. when another save is loaded. */
export function resetJuniorView() {
    lastGrid = null;
    setSeries(1);
}

contractModal?.addEventListener("hidden.bs.modal", () => {
    if (activeFormula !== 1) {
        new Command("juniorGridRequest", { formula: activeFormula }).execute();
    }
});

/**
 * Draws the F2/F3 grid sent by the backend ("Junior grid fetched").
 * @param {{formula:number, teams:Array, pool:Array}} grid
 */
export function renderJuniorGrid(grid) {
    if (!grid || grid.formula !== activeFormula) return;
    lastGrid = grid;

    const height = SERIES_HEIGHTS[grid.teams.length]
        || document.querySelector("#transfersMainLayout .teams-columns")?.style.height
        || "";
    document.querySelectorAll(".junior-resizable").forEach((el) => { el.style.height = height; });

    gridDiv.innerHTML = "";
    const accent = grid.formula === 2 ? "var(--f2-back)" : "var(--f3-back)";
    for (const team of grid.teams) {
        const card = document.createElement("div");
        card.className = "team-template junior-team-card";
        card.dataset.teamid = team.teamID;
        card.style.setProperty("--junior-accent", accent);

        const header = document.createElement("div");
        header.className = "new-logo-and-name";
        const logoBox = document.createElement("div");
        logoBox.className = "junior-card-logo";
        const logo = document.createElement("img");
        logo.src = logos_disc[team.teamID];
        logo.dataset.juniorTeamId = team.teamID;
        logoBox.appendChild(logo);
        const name = document.createElement("div");
        name.className = "team-name bold-font";
        name.textContent = juniorTeamName(team.teamID);
        header.append(logoBox, name);

        const seats = document.createElement("div");
        seats.className = "drivers-section junior-seats";
        for (let pos = 1; pos <= team.seats; pos++) {
            const seat = document.createElement("div");
            seat.className = "junior-seat";
            seat.dataset.teamid = team.teamID;
            seat.dataset.pos = pos;
            const driver = team.drivers[pos];
            if (driver) seat.appendChild(createDriverPill(driver, grid.formula, true));
            seats.appendChild(seat);
        }

        card.append(header, seats);
        gridDiv.appendChild(card);
    }

    poolDiv.innerHTML = "";
    const otherSeries = grid.formula === 2 ? "F3" : "F2";
    const groups = [
        { title: `${otherSeries} drivers`, drivers: grid.pool.filter(d => d.juniorTeamID) },
        { title: "F1 reserves & affiliates", drivers: grid.pool.filter(d => !d.juniorTeamID && d.f1TeamID) },
        { title: "Free agents", drivers: grid.pool.filter(d => !d.juniorTeamID && !d.f1TeamID) },
    ];
    for (const group of groups) {
        if (!group.drivers.length) continue;
        const section = document.createElement("div");
        section.className = "junior-pool-group";
        const title = document.createElement("div");
        title.className = "junior-pool-title bold-font";
        title.textContent = group.title;
        section.appendChild(title);
        group.drivers.forEach(d => section.appendChild(createDriverPill(d, grid.formula, false)));
        poolDiv.appendChild(section);
    }
    applyNameFilter();
}

function createDriverPill(driver, formula, seated) {
    const pill = document.createElement("div");
    pill.className = "junior-driver";
    pill.dataset.driverid = driver.id;
    pill.dataset.name = driverFullName(driver);
    if (driver.f1TeamID) {
        pill.classList.add(team_dict[driver.f1TeamID] + "-transparent");
    }

    // Logo of the junior team for drivers coming from the other series
    const juniorTeam = driver.juniorTeamID;
    const fromOtherSeries = juniorTeam && !seated
        && (formula === 2 ? f3_teams : f2_teams).includes(juniorTeam);
    if (fromOtherSeries) {
        const logoBox = document.createElement("div");
        logoBox.className = "junior-formula-logo " + (f2_teams.includes(juniorTeam) ? "f2-team" : "f3-team");
        const img = document.createElement("img");
        img.src = logos_disc[juniorTeam];
        img.dataset.juniorTeamId = juniorTeam;
        img.draggable = false;
        logoBox.appendChild(img);
        pill.appendChild(logoBox);
    }

    const nameContainer = document.createElement("div");
    nameContainer.className = "name-container";
    const first = document.createElement("span");
    const last = document.createElement("span");
    format_name(pill.dataset.name, [driver.firstName, driver.lastName], first, last);
    last.classList.add("bold-font");
    if (driver.f1TeamID) last.classList.add(team_dict[driver.f1TeamID] + "font");
    nameContainer.append(first, last);
    pill.appendChild(nameContainer);

    // Seats are handled by dragging; the pencil edits the F1 reserve/affiliate contract, if any
    if (driver.f1TeamID) {
        const iconBox = document.createElement("div");
        iconBox.className = "custom-icon";
        const icon = document.createElement("i");
        icon.className = "bi bi-pencil-square";
        icon.title = "Edit F1 contract";
        icon.addEventListener("click", (e) => {
            e.stopPropagation();
            openContractModal(driver.id);
        });
        iconBox.appendChild(icon);
        pill.appendChild(iconBox);
    }
    return pill;
}

/** Same contract modal as the F1 grid: it lives on the driver's (hidden) F1 pill. */
function openContractModal(driverID) {
    const f1Icon = document.querySelector(`#transfersMainLayout .free-driver[data-driverid="${driverID}"] .custom-icon i`);
    f1Icon?.click();
}

function applyNameFilter() {
    const q = (nameFilter.value || "").trim().toLowerCase();
    clearFilterIcon.classList.toggle("d-none", q === "");
    poolDiv.querySelectorAll(".junior-pool-group").forEach((group) => {
        let visible = 0;
        group.querySelectorAll(".junior-driver").forEach((pill) => {
            const show = !q || pill.dataset.name.toLowerCase().includes(q);
            pill.classList.toggle("d-none", !show);
            if (show) visible++;
        });
        group.classList.toggle("d-none", visible === 0);
    });
}

nameFilter.addEventListener("input", applyNameFilter);
clearFilterIcon.addEventListener("click", () => {
    nameFilter.value = "";
    applyNameFilter();
});

function pointIn(el, x, y) {
    const r = el.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

let dragOrigin = null;

interact(".junior-driver").draggable({
    // No inertia: the drop target is where the pointer is released
    inertia: false,
    listeners: {
        start(event) {
            const target = event.target;
            dragOrigin = target.parentNode;
            const rect = target.getBoundingClientRect();
            target.style.width = rect.width + "px";
            target.style.position = "fixed";
            target.style.top = rect.top + "px";
            target.style.left = rect.left + "px";
            target.style.zIndex = 10;
        },
        move(event) {
            const target = event.target;
            const x = (parseFloat(target.dataset.x) || 0) + event.dx;
            const y = (parseFloat(target.dataset.y) || 0) + event.dy;
            target.style.transform = `translate(${x}px, ${y}px)`;
            target.dataset.x = x;
            target.dataset.y = y;
        },
        end(event) {
            const target = event.target;
            target.style.position = "relative";
            target.style.top = "auto";
            target.style.left = "auto";
            target.style.width = "auto";
            target.style.transform = "none";
            target.style.zIndex = 1;
            target.dataset.x = 0;
            target.dataset.y = 0;

            const x = event.clientX;
            const y = event.clientY;
            const seat = Array.from(gridDiv.querySelectorAll(".junior-seat")).find(s => pointIn(s, x, y));
            const fromSeat = dragOrigin?.classList.contains("junior-seat") ? dragOrigin : null;

            if (seat && seat !== fromSeat) {
                assignToSeat(target, seat, fromSeat);
            } else if (!seat && fromSeat && pointIn(poolDiv.parentNode, x, y)) {
                releaseFromSeat(target, fromSeat);
            }
            dragOrigin = null;
        },
    },
});

function assignToSeat(pill, seat, fromSeat) {
    const teamID = Number(seat.dataset.teamid);
    const occupant = seat.querySelector(".junior-driver");
    // Optimistic move; the grid is redrawn with what the backend saved
    seat.appendChild(pill);
    if (occupant) {
        if (fromSeat) fromSeat.appendChild(occupant);
        else occupant.remove();
    }
    new Command("juniorSeatAssign", {
        driverID: Number(pill.dataset.driverid),
        teamID,
        posInTeam: Number(seat.dataset.pos),
        formula: activeFormula,
        driver: pill.dataset.name,
        otherDriver: occupant?.dataset.name,
        team: juniorTeamName(teamID),
    }).execute();
}

function releaseFromSeat(pill, fromSeat) {
    pill.remove();
    new Command("juniorSeatRelease", {
        driverID: Number(pill.dataset.driverid),
        formula: activeFormula,
        driver: pill.dataset.name,
    }).execute();
}
