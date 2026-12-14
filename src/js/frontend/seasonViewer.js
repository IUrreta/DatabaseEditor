import { races_names, names_full, team_dict, codes_dict, countries_data, combined_dict, logos_disc, races_map, driversTableLogosDict, f1_teams, f2_teams, f3_teams } from "./config";
import { getCustomTeamLogo, hasCustomTeamStyle } from "./teamCustomization.js";
import { resetH2H, queueAutoCompareDrivers } from './head2head';
import { game_version, custom_team, manageSaveButton, new_update_notifications, updateFront } from "./renderer";
import { insert_space, manageColor, setCurrentSeason, format_name } from "./transfers";
import { news_insert_space } from "../backend/scriptUtils/newsUtils.js";
import { Command } from "../backend/command.js";
import { getFlagUrl } from "./flags.js";




let seasonTable;
let teamsTable;
let races_ids = []
let seasonResults;
let calendarData;
let pointsOrPos = "points"
let currentFormula = 1
let alphaReplace = "alphatauri"
let alpineReplace = "alpine"
let alfaReplace = "alfa"
let redbullReplace = "redbull"
let astonReplace = "aston"
let williamsReplace = "williams"
let haasReplace = "haas"
let driverOrTeams = "drivers"
let isYearSelected = false
let racesLeftCount = 0, sprintsLeft = 0;
export let engine_allocations;
let driverCells;
let teamCells;
let standingsDetailsMode = 0;
let qualifyingHeightListenerAttached = false;
let winsHeightListenerAttached = false;
let driversStandingsHeightListenerAttached = false;
let teamsStandingsHeightListenerAttached = false;
let comparisonsHeightListenerAttached = false;
const sessionResultsEventsCache = new Map();
let sessionResultsActiveGpAnchor = null;
let sessionResultsActiveGpMeta = null;
let sessionResultsLastFetched = null;
let sessionResultsEditMode = false;
let sessionResultsEditDotdId = null; // Driver of the Day picked while editing a race
let sessionResultsDraggedRow = null;
let sessionResultsDragRaf = 0;
let sessionResultsDragY = 0;
let sessionResultsPointsInfo = null;
let sessionResultsPointsInfoPromise = null;
let sessionResultsCompactMode = false;
let sessionResultsYearSelectionToken = 0;

function addDropdownCheckIcons(menuEl) {
    if (!menuEl) return;
    menuEl.querySelectorAll(".redesigned-dropdown-item").forEach((item) => {
        if (item.dataset.noCheck === "1") return;
        if (item.closest(".dropdown-submenu-menu")) return;
        if (item.querySelector("i.bi-check")) return;
        const icon = document.createElement("i");
        icon.classList.add("bi", "bi-check", "unactive");
        item.appendChild(icon);
    });
}

function syncDropdownCheckIcons(menuEl, isSelected) {
    if (!menuEl || typeof isSelected !== "function") return;
    addDropdownCheckIcons(menuEl);
    menuEl.querySelectorAll(".redesigned-dropdown-item").forEach((item) => {
        const selected = Boolean(isSelected(item));
        item.querySelector("i.bi-check")?.classList.toggle("unactive", !selected);
    });
}

function syncTableTypeDropdownChecks() {
    const menu = document.getElementById("tableTypeDropdown");
    syncDropdownCheckIcons(menu, (item) => item.dataset.value === String(pointsOrPos));
}

function syncSeriesTypeDropdownChecks() {
    const menu = document.getElementById("seriesTypeDropdown");
    const selected = document.getElementById("seriesTypeButton")?.dataset?.value ?? String(currentFormula);
    syncDropdownCheckIcons(menu, (item) => item.dataset.value === String(selected));
}

function syncRecordsTypeDropdownChecks() {
    const menu = document.getElementById("recordsTypeDropdown");
    const selected = document.getElementById("recordsTypeButton")?.dataset?.value;
    syncDropdownCheckIcons(menu, (item) => item.dataset.value === String(selected));
}

function syncYearDropdownChecks() {
    const menu = document.getElementById("yearMenu");
    const selected = document.getElementById("yearButton")?.dataset?.year;
    syncDropdownCheckIcons(menu, (item) => item.dataset.year === String(selected));
}

function applyStandingsDetailsState() {
    const seasonViewer = document.getElementById("season_viewer");
    const button = document.getElementById("standingsDetailsButton");
    const label = button?.querySelector("span");
    const icons = button?.querySelectorAll("i");
    const mainIcon = icons?.[0];
    const slashIcon = icons?.[1];
    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    const detailsEnabled = standingsDetailsMode === 1 || standingsDetailsMode === 2;
    const compactEnabled = standingsDetailsMode === 2;

    seasonViewer.classList.toggle("standings-details-enabled", detailsEnabled);
    seasonViewer.classList.toggle("standings-compact-mode", compactEnabled);

    button.classList.toggle("compact-mode", compactEnabled);

    if (standingsDetailsMode === 0) {
        label.textContent = "Show details";
    }
    else if (standingsDetailsMode === 1) {
        label.textContent = "Compact table";
    }
    else {
        label.textContent = "Reset table";
    }

    if (mainIcon && slashIcon) {
        mainIcon.className = compactEnabled ? "bi bi-layout-sidebar-inset" : "bi bi-eye";
        mainIcon.style.display = standingsDetailsMode === 0 ? "none" : "inline";
        slashIcon.style.display = standingsDetailsMode === 0 ? "inline" : "none";
    }

    if (typeVal === "standings") {
        manage_show_tables();
    }
}

function setStandingsPositionChange(changeDiv, lastPositionChange) {
    if (!changeDiv) return;
    const numberEl = changeDiv.querySelector(".standings-pos-change-number");
    const iconEl = changeDiv.querySelector("i");
    // In DB: negative = gained positions, positive = lost positions.
    // UI: positive = gained, negative = lost.
    const dbChange = Number(lastPositionChange) || 0;
    const change = -dbChange;

    changeDiv.classList.remove("up", "down", "neutral");

    if (numberEl) {
        numberEl.textContent = `${Math.abs(change)}`;
    }

    if (iconEl) {
        if (change > 0) {
            iconEl.className = "bi bi-caret-up-fill";
            changeDiv.classList.add("up");
        }
        else if (change < 0) {
            iconEl.className = "bi bi-caret-down-fill";
            changeDiv.classList.add("down");
        }
        else {
            iconEl.className = "bi bi-dash";
            changeDiv.classList.add("neutral");
        }
    }
}

function setStandingsPointsGap(gapDiv, gapToLeader) {
    if (!gapDiv) return;
    const gap = Number(gapToLeader);
    gapDiv.textContent = gap === 0 ? "0" : `+${Math.max(0, gap)}`;
}

function updateStandingsPointsGaps(rows, leaderPoints) {
    rows.forEach((row) => {
        const gap = Number(leaderPoints) - Number(row.points);
        setStandingsPointsGap(row.pointsGapDiv, gap);
    });
}

function hasLastRaceDoublePoints(pointsInfo) {
    return Number(pointsInfo?.isLastRaceDouble ?? pointsInfo?.isLastraceDouble) === 1;
}

function getRemainingStandingsPoints(events, lastCompletedRaceId, pointsInfo, maxRacePoints, maxSprintPoints) {
    if (!Array.isArray(events) || events.length === 0) {
        return { racesLeft: 0, sprintsLeft: 0, pointsRemaining: 0 };
    }

    const lastRaceIndex = events.findIndex(event => Number(event?.[0]) === Number(lastCompletedRaceId));
    if (lastRaceIndex < 0) {
        return { racesLeft: 0, sprintsLeft: 0, pointsRemaining: 0 };
    }

    const remainingEvents = events.slice(lastRaceIndex + 1);
    const racesLeft = remainingEvents.length;
    const sprintsLeftLocal = remainingEvents.filter(event => Number(event?.[2]) === 1).length;
    const finalRaceStillRemaining = remainingEvents.length > 0;
    const isDoublePoints = hasLastRaceDoublePoints(pointsInfo);
    const fastestLapBonus = Number(pointsInfo?.fastestLapBonusPoint) === 1;
    const poleBonus = Number(pointsInfo?.poleBonusPoint) === 1;

    const pointsRemaining = racesLeft * maxRacePoints + sprintsLeftLocal * maxSprintPoints +
        (isDoublePoints && finalRaceStillRemaining ? maxRacePoints : 0) +
        (fastestLapBonus ? racesLeft : 0) +
        (poleBonus ? racesLeft : 0);

    return {
        racesLeft,
        sprintsLeft: sprintsLeftLocal,
        pointsRemaining
    };
}

document.getElementById("standingsDetailsButton").addEventListener("click", function () {
    standingsDetailsMode = (standingsDetailsMode + 1) % 3;
    applyStandingsDetailsState();
});
applyStandingsDetailsState();


export let engine_names = { //this one is changed as the user adds engines, so it will stayhere
    1: "Ferrari",
    4: "Rbpt",
    7: "Mercedes",
    10: "Renault"
}

export function addEngineName(id, name) {
    engine_names[id] = name
}

export function deleteEngineName(id) {
    delete engine_names[id]
}

export function setEngineAllocations(allocations) {
    engine_allocations = allocations
}

export function getEngineLogoSrc(name) {
    const normalized = String(name || "").toLowerCase()
    if (normalized.includes("ferrari")) return "../assets/images/logos/ferrari.png"
    if (normalized.includes("rbpt") || normalized.includes("red bull")) return "../assets/images/logos/redbull.png"
    if (normalized.includes("mercedes")) return "../assets/images/logos/mercedes.png"
    if (normalized.includes("renault")) return "../assets/images/logos/renault.png"
    if (normalized.includes("honda")) return "../assets/images/logos/honda.png"
    if (normalized.includes("audi")) return "../assets/images/logos/audi.png"
    if (normalized.includes("ford")) return "../assets/images/logos/ford.png"
    if (normalized.includes("bmw")) return "../assets/images/logos/bmw.png"
    if (normalized.includes("porsche")) return "../assets/images/logos/porsche.png"
    if (normalized.includes("toyota")) return "../assets/images/logos/toyota.png"
    //if name contains baby we should return this emoji ☺️ 
    if (normalized.includes("babi")) return emojiToDataUri("☺️");
    return "../assets/images/engine.png"
}

function emojiToDataUri(emoji) {
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="-10 -10 120 120">
      <text x="50" y="50"
            text-anchor="middle"
            dominant-baseline="middle"
            font-size="100"
            font-family="Apple Color Emoji, Segoe UI Emoji, Noto Color Emoji, sans-serif">
        ${emoji}
      </text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}


export function resetViewer() {
    if (seasonTable) {
        seasonTable.destroy()
    }
    pointsOrPos = "points"
    if (teamsTable) {
        teamsTable.destroy()
    }
}

export function resetYearButtons() {
    document.getElementById("yearButton").textContent = "Year"
    isYearSelected = false
    manage_show_tables()
    document.getElementById("yearButtonH2H").textContent = "Year"
    document.getElementById("yearPredictionButton").textContent = "Year"
    document.getElementById("yearPredictionModalButton").textContent = "Year"
}



/**
 * Pills for the drivers and teams tables
 */
document.getElementById("driverspill").addEventListener("click", function () {
    driverOrTeams = "drivers"
    manageDriversTeamsModeChanged()
})

document.getElementById("teamspill").addEventListener("click", function () {
    driverOrTeams = "teams"
    manageDriversTeamsModeChanged()
})

function manageDriversTeamsModeChanged() {
    updateAllTimeVisibilityForTeamsRecords();
    updateTopPanelControlsVisibility();
    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    if (typeVal === "standings") {
        manage_show_tables();
        return;
    }
    if (typeVal === "seasonreview") {
        return;
    }
    manageRecordsSelected(null);
}

function updateAllTimeVisibilityForTeamsRecords() {
    const allTime = document.getElementById("allTimeRecords");
    if (!allTime) return;

    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    const allowAllTime = currentFormula === 1 && driverOrTeams !== "teams" && typeVal !== "standings" && typeVal !== "seasonreview" && typeVal !== "sessionresults";
    allTime.classList.toggle("d-none", !allowAllTime);
}

function updateTopPanelControlsVisibility() {
    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    const showStandingsOnlyControls = typeVal === "standings";
    const hideDriversTeamsPills = typeVal === "seasonreview" || typeVal === "sessionresults";

    const editToggle = document.getElementById("sessionResultsEditToggle");
    if (editToggle) {
        const meta = sessionResultsLastFetched?.meta || {};
        const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
        const showEdit = typeVal === "sessionresults" && (sessionKeyLower === "race" || sessionKeyLower === "sprintrace");
        editToggle.classList.toggle("d-none", !showEdit);
    }
    const compactToggle = document.getElementById("sessionResultsCompactToggle");
    if (compactToggle) {
        compactToggle.classList.toggle("d-none", typeVal !== "sessionresults");
    }

    const exportBtn = document.getElementById("sessionResultsExportRltoolsButton");
    if (exportBtn) {
        exportBtn.classList.toggle("d-none", typeVal !== "sessionresults");
    }

    const sessionStepButton = document.getElementById("sessionResultsSessionStepButton");
    if (sessionStepButton) {
        sessionStepButton.classList.toggle("d-none", !shouldShowSessionResultsSessionStepButton(typeVal));
    }

    const driversTeamsPills = document.querySelector("#season_viewer .drivers-teams-pills");
    if (driversTeamsPills) {
        driversTeamsPills.classList.toggle("d-none", hideDriversTeamsPills);
    }

    const standingsDetailsButton = document.getElementById("standingsDetailsButton");
    if (standingsDetailsButton) {
        standingsDetailsButton.classList.toggle("d-none", !showStandingsOnlyControls);
    }

    const tableTypeWrapper = document.getElementById("tableTypeButton")?.closest(".dropdown-global");
    if (tableTypeWrapper) {
        tableTypeWrapper.classList.toggle("d-none", !showStandingsOnlyControls);
    }

    const hideHistoric = document.querySelector(".hide-historic-drivers");
    if (hideHistoric) {
        const showHideHistoric = currentFormula === 1 && !showStandingsOnlyControls && typeVal !== "seasonreview" && typeVal !== "sessionresults" && driverOrTeams !== "teams";
        hideHistoric.classList.toggle("d-none", !showHideHistoric);
    }

    updateAllTimeVisibilityForTeamsRecords();
    syncSessionResultsSessionStepButton();
}

function shouldShowBothStandingsTables() {
    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    return typeVal === "standings" && standingsDetailsMode === 2 && isYearSelected;
}


function manage_show_tables() {
    const recordsList = document.querySelector(".records-list")
    recordsList.innerHTML = ""
    recordsList.classList.add("d-none")
    const sessionResultsTable = document.querySelector(".session-results-table")
    if (sessionResultsTable) sessionResultsTable.classList.add("d-none")
    const seasonReviewBento = document.querySelector(".season-review-bento")
    seasonReviewBento.classList.add("d-none")
    if (isYearSelected) {
        if (shouldShowBothStandingsTables()) {
            document.querySelector(".teams-table").classList.remove("d-none")
            document.querySelector(".drivers-table").classList.remove("d-none")
        }
        else if (driverOrTeams === "drivers") {
            document.querySelector(".teams-table").classList.add("d-none")
            document.querySelector(".drivers-table").classList.remove("d-none")
        }
        else {
            document.querySelector(".teams-table").classList.remove("d-none")
            document.querySelector(".drivers-table").classList.add("d-none")
        }
    }
    else {
        document.querySelector(".teams-table").classList.add("d-none")
        document.querySelector(".drivers-table").classList.add("d-none")
    }
}

document.querySelectorAll("#tableTypeDropdown a").forEach(function (elem) {     
    elem.addEventListener("click", function () {
        pointsOrPos = elem.dataset.value
        //count time to execute the function
        let start = performance.now()
        change_points_pos_drivers()
        let end = performance.now()
        start = performance.now()
        change_points_pos_teams()
        end = performance.now()
        document.querySelector("#tableTypeButton span").textContent = elem.textContent
        syncTableTypeDropdownChecks()
    })
})

function forceStandingsCurrentSeason() {
    const recordsButton = document.getElementById("recordsTypeButton")
    const standingsItem = document.querySelector("#recordsTypeDropdown a[data-value='standings']")
    if (recordsButton) {
        recordsButton.dataset.value = "standings"
        const label = recordsButton.querySelector("span.dropdown-label")
        if (label) {
            label.textContent = standingsItem ? standingsItem.textContent : "Standings"
        }
    }
    syncRecordsTypeDropdownChecks()
    updateTopPanelControlsVisibility();

    const yearMenu = document.querySelector("#yearMenu")
    const yearItems = yearMenu ? Array.from(yearMenu.querySelectorAll("a")) : []
    if (yearItems.length > 1) {
        const currentYearEl = yearItems.find(item => item.dataset.year !== "all")
        if (currentYearEl) {
            manageRecordsSelected(currentYearEl)
        }
    }
}

function updateSeriesControls() {
    const showRecordsControls = currentFormula === 1
    const recordsWrapper = document.getElementById("recordsTypeButton")?.closest(".dropdown-global")
    const yearWrapper = document.getElementById("yearButton")?.closest(".dropdown-global")
    if (recordsWrapper) {
        recordsWrapper.classList.toggle("d-none", !showRecordsControls)
    }
    if (yearWrapper) {
        yearWrapper.classList.toggle("d-none", !showRecordsControls)
    }
}

document.querySelectorAll("#seriesTypeDropdown a").forEach(function (elem) {    
    elem.addEventListener("click", function () {
        const value = parseInt(elem.dataset.value, 10)
        currentFormula = value
        const seriesButton = document.getElementById("seriesTypeButton")        
        seriesButton.querySelector("span.dropdown-label").textContent = elem.textContent
        seriesButton.dataset.value = elem.dataset.value
        syncSeriesTypeDropdownChecks()
        updateSeriesControls()
        if (currentFormula !== 1) {
            forceStandingsCurrentSeason()
        }
        else if (document.querySelector("#recordsTypeButton").dataset.value === "standings") {
            manageRecordsSelected(null)
        }
    })
})




function change_points_pos_drivers() {
    driverCells.forEach(function (cell) {
        if (cell.dataset[pointsOrPos] !== undefined) {
            cell.innerText = cell.dataset[pointsOrPos]
        }
        else {
            cell.innerText = "-"
        }
    })
}

function renderTeamCellList(cell, values) {
    cell.innerHTML = ""
    if (!Array.isArray(values) || values.length === 0) {
        cell.innerText = "-"
        return
    }
    const container = document.createElement("div")
    container.className = "teams-table-multi"
    values.forEach((value) => {
        const item = document.createElement("div")
        item.className = "teams-table-multi-item"
        item.textContent = value
        container.appendChild(item)
    })
    cell.appendChild(container)
}

function change_points_pos_teams() {
    teamCells.forEach(function (cell) {
        if (currentFormula === 3 && (pointsOrPos === "pos" || pointsOrPos === "quali")) {
            const listKey = pointsOrPos === "pos" ? "poslist" : "qualilist"
            if (cell.dataset[listKey]) {
                try {
                    const values = JSON.parse(cell.dataset[listKey])
                    renderTeamCellList(cell, values)
                    return
                } catch (err) {
                    // fall back to text if data is malformed
                }
            }
        }
        if (cell.dataset[pointsOrPos] !== undefined) {
            cell.innerText = cell.dataset[pointsOrPos]
        }
        else {
            cell.innerText = "-"
        }
    })

}

function getTeamAbbr(teamId) {
    const abbr = team_dict[teamId]
    return abbr ? abbr.toUpperCase() : ""
}

function buildTeamAbbrElement(teamId, sizeClass) {
    const abbr = getTeamAbbr(teamId)
    const abbrDiv = document.createElement("div")
    abbrDiv.classList = "team-logo-abbr"
    if (sizeClass) {
        abbrDiv.classList.add(sizeClass)
    }
    //get team logo from logos_disc if exists
    let logo_src = logos_disc[teamId]
    if (logo_src) {
        let logo = document.createElement("img")
        logo.classList = sizeClass
        logo.dataset.teamid = teamId
        logo.setAttribute("src", logo_src)
        abbrDiv.appendChild(logo)
    }
    else{
        abbrDiv.textContent = abbr
    }
    return abbrDiv
}

function createHeaderCell(trackId, labelSuffix = "", baseClass = "drivers-table-normal") {
    let headerPos = document.createElement("div")
    headerPos.className = `${baseClass} bold-font flag-header`
    let headerPosFlag = document.createElement("img")
    let race = races_map[trackId]
    let flag_src = codes_dict[race]
    headerPosFlag.src = flag_src
    headerPosFlag.alt = ""
    headerPos.title = getGpDisplayName(trackId)
    let headerPosDiv = document.createElement("div")
    headerPosDiv.classList.add("text-in-front")
    headerPosDiv.classList.add("bold-font")
    const trackLabel = race?.startsWith("mod") ? getGpDisplayName(trackId).slice(0, 3).toUpperCase() : races_names[trackId]
    headerPosDiv.innerText = labelSuffix ? `${labelSuffix}` : trackLabel
    if (labelSuffix === "SPR") {
        headerPosDiv.classList.add("sprint-label")
        headerPosDiv.classList.add("sprint-result-cell")
    }
    headerPos.appendChild(headerPosFlag)
    headerPos.appendChild(headerPosDiv)
    return headerPos
}

function formatDriverCellValue(value, type) {
    if (value === null || value === undefined) {
        return "-"
    }
    return manage_dataset_info_driver(value, undefined, type)
}

function isRaceDnf(entry, useSprint = false) {
    if (!entry) return false
    if (useSprint) {
        return Number(entry?.sprintPoints) === -1 || Number(entry?.sprintPos) === -1
    }
    return Boolean(entry?.dnf) || Number(entry?.points) === -1 || Number(entry?.finishingPos) === -1
}

function hasFastestLapMark(race, allRaces = []) {
    if (!race) return false
    if (typeof race?.fastestLapWinner === "boolean") {
        return race.fastestLapWinner
    }

    const fastestLap = Number(race?.fastestLap ?? 0)
    if (fastestLap > 1) {
        const bestLap = allRaces
            .map((entry) => Number(entry?.fastestLap ?? 0))
            .filter((value) => value > 1)
            .reduce((best, value) => (best == null || value < best ? value : best), null)
        return bestLap != null && Math.abs(fastestLap - bestLap) < 1e-6
    }

    return Boolean(race?.fastestLap)
}

function syncFormulaFromCalendar(formula) {
    const seriesButton = document.getElementById("seriesTypeButton")        
    if (seriesButton) {
        const label = formula === 2 ? "F2" : (formula === 3 ? "F3" : "F1")
        seriesButton.querySelector("span.dropdown-label").textContent = label
        seriesButton.dataset.value = String(formula)
    }

    syncSeriesTypeDropdownChecks()
    
    updateSeriesControls()
}

export function new_drivers_table(data) {
    calendarData = data
    syncFormulaFromCalendar(currentFormula)
    races_ids = []
    let header = document.querySelector(".drivers-table-header")
    header.innerHTML = ""
    let driverDiv = document.createElement("div")
    driverDiv.classList = "drivers-table-driver bold-font"
    driverDiv.innerText = "DRIVER"
    let PositionDiv = document.createElement("div")
    PositionDiv.classList = "drivers-table-position bold-font"
    PositionDiv.innerText = "#"
    header.appendChild(PositionDiv)
    let posChangeHeader = document.createElement("div")
    posChangeHeader.classList = "standings-pos-change bold-font"
    posChangeHeader.innerText = ""
    header.appendChild(posChangeHeader)
    header.appendChild(driverDiv)
    const isF1 = currentFormula === 1
    const driversData = document.querySelector(".drivers-table-data")
    driversData.className = "drivers-table-data"
    if (currentFormula === 2) {
        driversData.classList.add("f2-table-data")
    }
    else if (currentFormula === 3) {
        driversData.classList.add("f3-table-data")
    }
    data.forEach(function (elem) {
        const raceId = elem[0]
        const trackId = elem[1]
        races_ids.push(raceId)
        if (isF1) {
            header.appendChild(createHeaderCell(trackId))
        }
        else {
            header.appendChild(createHeaderCell(trackId, "SPR"))
            header.appendChild(createHeaderCell(trackId))
        }
    })
    let GapDiv = document.createElement("div")
    GapDiv.classList = "standings-points-gap bold-font"
    GapDiv.innerText = ""
    header.appendChild(GapDiv)
    let PointsDiv = document.createElement("div")
    PointsDiv.classList = "drivers-table-points bold-font"
    PointsDiv.innerText = "PTS"
    header.appendChild(PointsDiv)

}

export function new_teams_table(data) {
    calendarData = data
    races_ids = []
    let header = document.querySelector(".teams-table-header")
    header.innerHTML = ""
    let driverDiv = document.createElement("div")
    driverDiv.classList = "teams-table-team bold-font"
    driverDiv.innerText = "TEAM"
    let PositionDiv = document.createElement("div")
    PositionDiv.classList = "teams-table-position bold-font"
    PositionDiv.innerText = "#"
    header.appendChild(PositionDiv)
    let posChangeHeader = document.createElement("div")
    posChangeHeader.classList = "standings-pos-change bold-font"
    posChangeHeader.innerText = ""
    header.appendChild(posChangeHeader)
    header.appendChild(driverDiv)
    const isF1 = currentFormula === 1
    const teamsData = document.querySelector(".teams-table-data")
    teamsData.className = "teams-table-data"
    if (currentFormula === 2) {
        teamsData.classList.add("f2-table-data")
    }
    else if (currentFormula === 3) {
        teamsData.classList.add("f3-table-data")
    }
    data.forEach(function (elem) {
        const raceId = elem[0]
        const trackId = elem[1]
        races_ids.push(raceId)
        if (isF1) {
            header.appendChild(createHeaderCell(trackId, "", "teams-table-normal"))
        }
        else {
            header.appendChild(createHeaderCell(trackId, "SPR", "teams-table-normal"))
            header.appendChild(createHeaderCell(trackId, "", "teams-table-normal"))
        }
    })
    let GapDiv = document.createElement("div")
    GapDiv.classList = "standings-points-gap bold-font"
    GapDiv.innerText = ""
    header.appendChild(GapDiv)
    let PointsDiv = document.createElement("div")
    PointsDiv.classList = "teams-table-points bold-font"
    PointsDiv.innerText = "PTS"
    header.appendChild(PointsDiv)
}

function checkscroll() {
    let datazone = document.querySelector(".drivers-table-data")
    let pointscol = document.querySelector(".drivers-table-header").querySelector(".drivers-table-points")
    if (datazone.scrollHeight > datazone.clientHeight) {
        pointscol.style.width = "84px"
    }
    else {
        pointscol.style.width = "80px"
    }
}

function new_color_drivers_table() {
    let datazone = document.querySelector(".drivers-table-data");
    let rows = datazone.querySelectorAll(".drivers-table-row");

    rows.forEach(function (row) {
        let cells = row.querySelectorAll(".drivers-table-normal");

        cells.forEach(function (cell) {
            let pos = cell.dataset.pos;

            if (pos) {
                let match = pos.match(/^(\d)(?:\s*\(.*\))?$/);
                if (match) {
                    let number = match[1];
                    if (number === "1") {
                        cell.classList.add("first");
                    } else if (number === "2") {
                        cell.classList.add("second");
                    } else if (number === "3") {
                        cell.classList.add("third");
                    }
                }
            }

            if (cell.dataset.fastlap === "1") {
                cell.classList.add("fastest");
            }
            if (cell.dataset.dotd === "true") {
                cell.classList.add("dotd");
            }
            if (cell.dataset.quali === "1") {
                cell.style.fontFamily = "Formula1Bold";
            }
        });
    });
}


function manage_teams_table_logos() {
    let logos = document.querySelectorAll(".teams-table-logo-inner")
    logos.forEach(function (logo) {
        const customLogo = getCustomTeamLogo(logo.dataset.teamid);
        if (customLogo) {
            if (logo.tagName !== "IMG") {
                const newElem = document.createElement("img");
                newElem.dataset.teamid = logo.dataset.teamid;
                logo.replaceWith(newElem);
                logo = newElem;
            }
            logo.className = "teams-table-logo-inner team-custom-logo team-custom-table-logo";
            logo.src = customLogo;
            return;
        }
        if (logo.dataset.teamid === "1") {
            logo.className = "teams-table-logo-inner ferrari-team-table-logo"
        }
        else if (logo.dataset.teamid === "2") {
            if (logo.tagName === "IMG") {
                const newElem = document.createElement("div");
                newElem.className = "teams-table-logo-inner mclaren-team-table-logo";
                newElem.dataset.teamid = logo.dataset.teamid;
                logo.replaceWith(newElem);
                logo = newElem;
            }
            else {
                logo.className = "teams-table-logo-inner mclaren-team-table-logo";
            }
        }
        else if (logo.dataset.teamid === "3") {
            if (redbullReplace === "redbull") {
                logo.className = "teams-table-logo-inner redbull-team-table-logo"
            }
            else if (redbullReplace === "ford") {
                logo.className = "teams-table-logo-inner ford-team-table-logo"
            }
            logo.src = logos_disc[3]
        }
        else if (logo.dataset.teamid === "4") {
            logo.className = "teams-table-logo-inner merc-team-table-logo"
        }
        else if (logo.dataset.teamid === "5") {
            if (alpineReplace === "alpine") {
                logo.className = "teams-table-logo-inner alpine-team-table-logo"
            }
            else if (alpineReplace === "andretti") {
                logo.className = "teams-table-logo-inner ferrari-team-table-logo"
                logo.src = "../assets/images/logos/andretti2.png"
            }
            else if (alpineReplace === "renault") {
                logo.className = "teams-table-logo-inner ferrari-team-table-logo"
                logo.src = "../assets/images/logos/renault2.png"
            }
            else if (alpineReplace === "cadillac") {
                logo.className = "teams-table-logo-inner cadillac-team-table-logo"
                logo.src = logos_disc[5]
            }
            else if (alpineReplace === "lotus") {
                logo.src = "../assets/images/logos/lotus2.png"
            }
        }
        else if (logo.dataset.teamid === "6") {
            if (williamsReplace === "williams") {
            logo.className = "teams-table-logo-inner williams-team-table-logo" 
            }
            else if (williamsReplace === "bmw") {
                logo.className = "teams-table-logo-inner bmw-team-table-logo"
            } 
            logo.src = logos_disc[6]
        }
        else if (logo.dataset.teamid === "7") {
            if (haasReplace === "toyota") {
                if (logo.tagName === "IMG") {
                    const newElem = document.createElement("div");
                    newElem.className = "teams-table-logo-inner toyota-team-table-logo";
                    newElem.dataset.teamid = logo.dataset.teamid;
                    logo.replaceWith(newElem);
                    logo = newElem;
                }
                else {
                    logo.className = "teams-table-logo-inner toyota-team-table-logo";
                }
            }
            else {
                if (logo.tagName !== "IMG") {
                    const newElem = document.createElement("img");
                    newElem.className = "teams-table-logo-inner haas-team-table-logo";
                    newElem.dataset.teamid = logo.dataset.teamid;
                    newElem.src = logos_disc[7];
                    logo.replaceWith(newElem);
                    logo = newElem;
                }
                else {
                    logo.className = "teams-table-logo-inner haas-team-table-logo";
                    logo.src = logos_disc[7];
                }
            }
        }
        else if (logo.dataset.teamid === "8") {
            if (alphaReplace === "alphatauri") {
                logo.className = "teams-table-logo-inner alphatauri-team-table-logo"
            }
            else if (alphaReplace === "visarb") {
                logo.className = "teams-table-logo-inner merc-team-table-logo"
            }
            else if (alphaReplace === "hugo") {
                logo.className = "teams-table-logo-inner hugo-team-table-logo"
            }
            else if (alphaReplace === "toyota") {
                if (logo.tagName === "IMG") {
                    const newElem = document.createElement("div");
                    newElem.className = "teams-table-logo-inner toyota-team-table-logo";
                    newElem.dataset.teamid = logo.dataset.teamid;
                    logo.replaceWith(newElem);
                    logo = newElem;
                }
                else {
                    logo.className = "teams-table-logo-inner toyota-team-table-logo";
                }
            }
            else if (alphaReplace === "porsche") {
                logo.className = "teams-table-logo-inner porsche-team-table-logo"
            }
            else if (alphaReplace === "brawn") {
                logo.className = "teams-table-logo-inner brawn-team-table-logo"
                logo.src = "../assets/images/logos/brawn2.png"
            }

            if (alphaReplace !== "toyota" && logo.tagName !== "IMG") {
                const newElem = document.createElement("img");
                newElem.className = logo.className;
                newElem.dataset.teamid = logo.dataset.teamid;
                newElem.src = logos_disc[8];
                logo.replaceWith(newElem);
                logo = newElem;
            }

            if (alphaReplace !== "brawn" && logo.tagName === "IMG") {
                logo.src = logos_disc[8];
            }
        }
        else if (logo.dataset.teamid === "9") {
            if (["audi", "sauber"].includes(alfaReplace)) {
                if (logo.tagName === "IMG") {
                    const newElem = document.createElement("div");
                    newElem.className = `teams-table-logo-inner ${alfaReplace}-team-table-logo`;
                    newElem.dataset.teamid = logo.dataset.teamid;
                    logo.replaceWith(newElem);
                    logo = newElem;
                }
                else {
                    logo.className = `teams-table-logo-inner ${alfaReplace}-team-table-logo`;
                }
            }
            else {
                if (logo.tagName !== "IMG") {
                    const newElem = document.createElement("img");
                    newElem.className = "teams-table-logo-inner";
                    newElem.dataset.teamid = logo.dataset.teamid;
                    newElem.src = logos_disc[9];
                    logo.replaceWith(newElem);
                    logo = newElem;
                }
                if (alfaReplace === "alfa") {
                    logo.className = "teams-table-logo-inner merc-team-table-logo"
                }
                else if (alfaReplace === "stake") {
                    logo.className = "teams-table-logo-inner stake-team-table-logo"
                }
                logo.src = logos_disc[9];
            }
        }
        else if (logo.dataset.teamid === "10") {
            if (astonReplace === "aston") {
                logo.className = "teams-table-logo-inner aston-team-table-logo"
            }
            else if (astonReplace === "racingpoint") {
                logo.className = "teams-table-logo-inner racingpoint-team-table-logo"
            }
            else if (astonReplace === "jordan") {
                logo.className = "teams-table-logo-inner jordan-team-table-logo"
            }
            logo.src = logos_disc[10]
        }
        else if (logo.dataset.teamid === "32") {
            logo.className = "teams-table-logo-inner custom-team-table-logo custom-replace"
        }
    })
}

function manage_teams_table_names() {
    let names = document.querySelectorAll(".teams-table-team")
    names.forEach(function (name) {
        if (hasCustomTeamStyle(name.dataset.teamid)) {
            name.firstChild.innerText = String(combined_dict[name.dataset.teamid] || "").toUpperCase()
            return
        }
        if (name.dataset.teamid === "5") {
            if (alpineReplace === "alpine") {
                name.firstChild.innerText = "ALPINE"
            }
            else if (alpineReplace === "andretti") {
                name.firstChild.innerText = "ANDRETTI"
            }
            else if (alpineReplace === "renault") {
                name.firstChild.innerText = "RENAULT"
            }
            else if (alpineReplace === "cadillac") {
                name.firstChild.innerText = "CADILLAC"
            }
            else if (alpineReplace === "lotus") {
                name.firstChild.innerText = "LOTUS"
            }
        }
        else if (name.dataset.teamid === "8") {
            if (alphaReplace === "alphatauri") {
                name.firstChild.innerText = "ALPHA TAURI"
            }
            else if (alphaReplace === "visarb") {
                name.firstChild.innerText = "VISA CASHAPP RB"
            }
            else if (alphaReplace === "hugo") {
                name.firstChild.innerText = "HUGO"
            }
            else if (alphaReplace === "toyota") {
                name.firstChild.innerText = "TOYOTA"
            }
            else if (alphaReplace === "porsche") {
                name.firstChild.innerText = "PORSCHE"
            }
            else if (alphaReplace === "brawn") {
                name.firstChild.innerText = "BRAWN GP"
            }
        }
        else if (name.dataset.teamid === "9") {
            if (alfaReplace === "alfa") {
                name.firstChild.innerText = "ALFA ROMEO"
            }
            else if (alfaReplace === "audi") {
                name.firstChild.innerText = "AUDI"
            }
            else if (alfaReplace === "stake") {
                name.firstChild.innerText = "STAKE SAUBER"
            }
            else if (alfaReplace === "sauber") {
                name.firstChild.innerText = "SAUBER"
            }
        }
        else if (name.dataset.teamid === "3") {
            if (redbullReplace === "redbull") {
                name.firstChild.innerText = "RED BULL"
            }
            else if (redbullReplace === "ford") {
                name.firstChild.innerText = "FORD"
            }
        }
        else if (name.dataset.teamid === "10") {
            if (astonReplace === "aston") {
                name.firstChild.innerText = "ASTON MARTIN"
            }
            else if (astonReplace === "racingpoint") {
                name.firstChild.innerText = "RACING POINT"
            }
            else if (astonReplace === "jordan") {
                name.firstChild.innerText = "JORDAN"
            }
        }
    })
}

function new_color_teams_table() {
    let datazone = document.querySelector(".teams-table-data")
    calendarData.forEach(function (race) {
        let id = race[0]
        let colCells = datazone.querySelectorAll(".teams-table-normal[data-raceid='" + id + "']");
        if (colCells.length > 0) {
            let values = [];
            colCells.forEach(function (cell, index) {
                let value = cell.dataset.points;
                values.push([value, index]);
                if (cell.dataset.quali1 === "1" || cell.dataset.quali2 === "1") {
                    cell.style.fontFamily = "Formula1Bold"
                }
                if (cell.dataset.fastlap1 === "1" || cell.dataset.fastlap2 === "1") {
                    cell.classList.add("fastest")
                }
            });
            const hasResults = values.some(([value], idx) => {
                const text = colCells[idx].textContent?.trim();
                return value !== undefined && value !== null && String(value) !== "" && text !== "-";
            });
            if (!hasResults) {
                return;
            }
            values.sort((a, b) => {
                function parseValue(val) {
                    if (val === null || val === undefined || val === "") return 0;
                    if (typeof val === "number") return val;

                    const match = String(val).match(/^(\d+)(?:\((\d+)\))?$/);
                    if (match) {
                        const base = parseInt(match[1], 10);
                        const extra = match[2] ? parseInt(match[2], 10) : 0;
                        return base + extra;
                    }
                    return 0;
                }

                const totalA = parseValue(a[0]);
                const totalB = parseValue(b[0]);

                return totalB - totalA;
            });
            let topThree = values.slice(0, 3);
            colCells[topThree[0][1]].classList.add("first");
            colCells[topThree[1][1]].classList.add("second");
            colCells[topThree[2][1]].classList.add("third");


        }
    })
}

function order_teams_table() {
    let datazone = document.querySelector(".teams-table-data")
    let rows = datazone.querySelectorAll(".teams-table-row")
    let ordered = Array.from(rows).sort((a, b) => parseInt(a.querySelector(".teams-table-position").innerText) - parseInt(b.querySelector(".teams-table-position").innerText))
    datazone.innerHTML = ""
    ordered.forEach(function (row, index) {
        let odd = index % 2 === 0
        if (odd) {
            row.classList.add("odd")
        }
        datazone.appendChild(row)
    })

}

export function new_load_drivers_table(data) {
    seasonResults = data
    let datazone = document.querySelector(".drivers-table-data")
    let pointsInfo = data[2]
    datazone.innerHTML = ""
    data = data[0]
    data = new_order_drivers(data)
    let driver1Poitns = 0, driver2Points = 0;
    const driverRows = [];
    data.forEach(function (driver, index) {
        let odd = index % 2 === 0
        let races_done = driver["races"].map(x => x.raceId)
        let result = new_addDriver(driver, races_done, odd)
        driverRows.push(result)
        const points = result.points
        if (index === 0) {
            driver1Poitns = points
        }
        else if (index === 1) {
            driver2Points = points
        }
    })

    const leaderPoints = driverRows[0]?.points ?? 0;
    updateStandingsPointsGaps(driverRows, leaderPoints);

    if (currentFormula === 1) {
        checkIfDriverIsChampion(data[0], driver1Poitns, driver2Points, pointsInfo, driverRows)
    }
    else {
        const firstDriverPos = document.querySelector(".drivers-table-data .drivers-table-position")
        const firstDriverPoints = document.querySelector(".drivers-table-data .drivers-table-points")
        if (firstDriverPos) firstDriverPos.classList.remove("champion")
        if (firstDriverPoints) firstDriverPoints.classList.remove("champion")
    }
    checkscroll()
    new_color_drivers_table()
    driverCells = document.querySelectorAll(".drivers-table-data .drivers-table-normal")
}

function checkIfDriverIsChampion(driver1, driver1Points, driver2Points, pointsInfo, driverRows = []) {
    if (driver1 !== undefined) {
        const lastRaceDone = driver1["races"][driver1["races"].length - 1]["raceId"];
        const maxRacePoints = Number(pointsInfo?.twoBiggestPoints?.[0]?.[0] ?? pointsInfo?.twoBiggestPoints?.[0] ?? 0);
        const remainingInfo = getRemainingStandingsPoints(calendarData, lastRaceDone, pointsInfo, maxRacePoints, 8);
        racesLeftCount = remainingInfo.racesLeft;
        sprintsLeft = remainingInfo.sprintsLeft;

        const pointsDif = driver1Points - driver2Points
        let pointsRemaining = remainingInfo.pointsRemaining;

        const firstDriverPos = document.querySelector(".drivers-table-data .drivers-table-position")
        const firstDriverPoints = document.querySelector(".drivers-table-data .drivers-table-points")
        const championClinched = pointsDif > pointsRemaining;
        if (championClinched) {
            firstDriverPos.classList.add("champion")
            firstDriverPoints.classList.add("champion")
        }
        else {
            firstDriverPos.classList.remove("champion")
            firstDriverPoints.classList.remove("champion")
        }

        driverRows.forEach((row) => {
            row?.row?.classList.remove("last-title-contender");
        });

        driverRows.forEach((row, index) => {
            if (!row?.pointsDiv) return;
            if (index === 0) {
                row.pointsDiv.classList.remove("eliminated");
                return;
            }
            const eliminated = (Number(row.points) + Number(pointsRemaining)) < Number(driver1Points);
            row.pointsDiv.classList.toggle("eliminated", eliminated);
        });

        if (!championClinched) {
            for (let i = driverRows.length - 1; i >= 0; i--) {
                const row = driverRows[i];
                if (!row?.row) continue;
                const hasChance = (Number(row.points) + Number(pointsRemaining)) >= Number(driver1Points);
                if (hasChance) {
                    row.row.classList.add("last-title-contender");
                    break;
                }
            }
        }
    }
}

function new_order_drivers(array) {
    return array.sort((a, b) => a["championshipPosition"] - b["championshipPosition"]);
}

export function update_logo(team, logo, newTeam) {
    if (team === "alpine") {
        alpineReplace = newTeam
        logos_disc[5] = logo
    }
    else if (team === "williams") {
        williamsReplace = newTeam
        logos_disc[6] = logo
    }
    else if (team === "haas") {
        haasReplace = newTeam || "haas"
        logos_disc[7] = logo
    }
    else if (team === "alphatauri") {
        alphaReplace = newTeam
        logos_disc[8] = logo
    }
    else if (team === "alfa") {
        alfaReplace = newTeam
        logos_disc[9] = logo
    }
    else if (team === "redbull") {
        redbullReplace = newTeam
        logos_disc[3] = logo
    }
    else if (team === "aston") {
        astonReplace = newTeam
        logos_disc[10] = logo
    }
}

export function reloadTables() {
    let datazone = document.querySelector(".drivers-table-data")
    //if not empty
    if (datazone.innerHTML !== "") {
        new_drivers_table(calendarData)
        new_load_drivers_table(seasonResults)
        new_teams_table(calendarData)
        new_load_teams_table(seasonResults)
    }
}

export function new_load_teams_table(data) {
    // Mantenemos el mismo "shape" de entrada:
    // data = [driversArray, pairTeamPos, pointsInfo]
    const pairTeamPos = data[data.length - 2];
    const pointsInfo = data[data.length - 1];

    // Mapa posEquipo -> posición (1..10)
    const pairTeamPosDict = {};
    pairTeamPos.forEach(function (pair) {
        pairTeamPosDict[pair[0]] = {
            pos: Number(pair[1]),
            lastPositionChange: Number(pair[2] ?? 0)
        };
    });

    // Ahora data[0] es el array de pilotos con formato-objeto
    const drivers = data[0];

    const datazone = document.querySelector(".teams-table-data");
    datazone.innerHTML = "";

    // Estructura: teamData[teamId] = Map<raceId, RaceObj[] de ese equipo en esa carrera>
    let teamIds = currentFormula === 1 ? f1_teams : (currentFormula === 2 ? f2_teams : f3_teams)
    const teamData = {};
    teamIds.forEach((id) => {
        teamData[id] = new Map();
    });

    if (currentFormula === 1 && game_version === 2024 && custom_team) {
        teamData[32] = new Map();
    }
    else{
        delete teamData[32];
        //remove 32 from teamIds
        teamIds = teamIds.filter(id => id !== 32);
    }

    // Construimos el map por equipo/carrera
    drivers.forEach(function (driver) {
        // driver.latestTeamId sigue existiendo, pero para cada carrera usamos race.teamId
        driver.races?.forEach(function (raceObj) {
            const team = raceObj.teamId;
            if (!teamData[team]) return;
            const bucket = teamData[team];
            const arr = bucket.get(raceObj.raceId) || [];
            arr.push(raceObj);
            bucket.set(raceObj.raceId, arr);
        });
    });

    // Normalizamos: aseguramos que cada equipo tenga entradas (vacías) para todas las carreras
    for (let team in teamData) {
        const bucket = teamData[team];
        races_ids.forEach(rid => {
            if (!bucket.has(rid)) bucket.set(rid, []); // aún no llegaron los 2 pilotos o no corrieron
        });
    }

    // Pintamos filas por equipo, usando tu orden/posiciones
    let team1Points = 0, team2Points = 0, firstTeamId = 0;
    const teamRows = [];
    teamIds.forEach((teamId) => {
        const teamInfo = pairTeamPosDict[teamId] || {};
        const pos = teamInfo.pos;
        const lastPositionChange = teamInfo.lastPositionChange;
        let teamName = combined_dict[teamId] //remove the final (F2) or (F3) that may exist
        if (teamName && (teamName.endsWith(" (F2)") || teamName.endsWith(" (F3)"))) {
            teamName = teamName.slice(0, -5)
        }
        teamName = formatTeamNameForDisplay(teamName);
        const result = new_addTeam(teamData[teamId], teamName, pos, teamId, lastPositionChange);
        const points = result.points;
        teamRows.push({ teamId, pos, points, row: result.row, posDiv: result.posDiv, pointsDiv: result.pointsDiv, pointsGapDiv: result.pointsGapDiv });
        if (pos === 1) {
            team1Points = points;
            firstTeamId = teamId;
        } else if (pos === 2) {
            team2Points = points;
        }
    });

    const needsFallbackPositions = false;
    const sortByPoints = currentFormula !== 1 || needsFallbackPositions;
    if (sortByPoints) {
        const sorted = [...teamRows].sort((a, b) => b.points - a.points);
        sorted.forEach((team, index) => {
            const position = index + 1;
            team.pos = position;
            if (team.posDiv) {
                team.posDiv.innerText = String(position);
                team.posDiv.dataset.position = String(position);
            }
        });
    }

    const leaderTeamPoints = teamRows.find(team => Number(team.pos) === 1)?.points ?? 0;
    updateStandingsPointsGaps(teamRows, leaderTeamPoints);

    new_color_teams_table();
    if (currentFormula === 1) {
        checkIfTeamIsChamp(team1Points, team2Points, pointsInfo, teamRows);
        manage_teams_table_logos();
        manage_teams_table_names();
    }
    else {
        const firstTeamPos = document.querySelector(".teams-table-data .teams-table-position")
        const firstTeamPoints = document.querySelector(".teams-table-data .teams-table-points")
        if (firstTeamPos) firstTeamPos.classList.remove("champion")
        if (firstTeamPoints) firstTeamPoints.classList.remove("champion")
    }
    order_teams_table();
    teamCells = document.querySelectorAll(".teams-table-data .teams-table-normal");
}

function checkIfTeamIsChamp(team1Points, team2Points, pointsInfo, teamRows = []) {
    const sortedTeams = [...teamRows]
        .filter(team => team)
        .sort((a, b) => Number(a.pos) - Number(b.pos));

    const leaderTeam = sortedTeams.find(team => Number(team.pos) === 1) || sortedTeams[0];
    const runnerUpTeam = sortedTeams.find(team => Number(team.pos) === 2) || sortedTeams[1];

    const leaderPoints = Number(leaderTeam?.points ?? team1Points) || 0;
    const runnerUpPoints = Number(runnerUpTeam?.points ?? team2Points) || 0;

    const pointsDif = leaderPoints - runnerUpPoints

    const maxFirstPoints = Number(pointsInfo?.twoBiggestPoints?.[0]?.[0] ?? pointsInfo?.twoBiggestPoints?.[0] ?? 0);
    const maxSecondPoints = Number(pointsInfo?.twoBiggestPoints?.[1]?.[0] ?? pointsInfo?.twoBiggestPoints?.[1] ?? 0);
    const maxTeamRacePoints = maxFirstPoints + maxSecondPoints;
    let pointsRemaining = racesLeftCount * maxTeamRacePoints + sprintsLeft * 15 +
        (hasLastRaceDoublePoints(pointsInfo) && racesLeftCount > 0 ? maxTeamRacePoints : 0) +
        (Number(pointsInfo?.fastestLapBonusPoint) === 1 ? racesLeftCount : 0) +
        (Number(pointsInfo?.poleBonusPoint) === 1 ? racesLeftCount : 0)


    const firstTeamRow = document.querySelector(
    ".teams-table-position[data-position='1']"
    )?.closest(".teams-table-row");
    const firstTeamPos = firstTeamRow?.querySelector(".teams-table-position");
    const firstTeamPoints = firstTeamRow?.querySelector(".teams-table-points");

    const championClinched = pointsDif > pointsRemaining;
    if (championClinched) {
        firstTeamPos.classList.add("champion")
        firstTeamPoints.classList.add("champion")
    }
    else {
        firstTeamPos.classList.remove("champion")
        firstTeamPoints.classList.remove("champion")
    }

    teamRows.forEach((team) => {
        team?.row?.classList.remove("last-title-contender");
    });

    teamRows.forEach((team) => {
        if (!team?.pointsDiv) return;
        if (Number(team.pos) === 1) {
            team.pointsDiv.classList.remove("eliminated");
            return;
        }
        const eliminated = (Number(team.points) + Number(pointsRemaining)) < Number(leaderPoints);
        team.pointsDiv.classList.toggle("eliminated", eliminated);
    });

    if (!championClinched) {
        for (let i = sortedTeams.length - 1; i >= 0; i--) {
            const team = sortedTeams[i];
            if (!team?.row) continue;
            const hasChance = (Number(team.points) + Number(pointsRemaining)) >= Number(leaderPoints);
            if (hasChance) {
                team.row.classList.add("last-title-contender");
                break;
            }
        }
    }
}

function new_addTeam(teamRaceMap, name, pos, id, lastPositionChange = 0) {
    // teamRaceMap: Map<raceId, RaceObj[]>
    let data = document.querySelector(".teams-table-data");
    let row = document.createElement("div");
    row.classList = "teams-table-row";

    let nameDiv = document.createElement("div");
    let teamName = document.createElement("span");
    nameDiv.dataset.teamid = id;
    nameDiv.classList = "teams-table-team bold-font";
    teamName.innerText = name.toUpperCase();
    nameDiv.appendChild(teamName);
    if (currentFormula === 1) {
        const engineId = engine_allocations?.[id]
        const engineNameText = engineId != null ? engine_names?.[engineId] : ""

        const engineDiv = document.createElement("div")
        engineDiv.className = "teams-table-engine"

        const engineLogo = document.createElement("img")
        engineLogo.className = "teams-table-engine-logo"
        engineLogo.src = getEngineLogoSrc(engineNameText)
        engineLogo.alt = ""
        engineLogo.setAttribute("aria-hidden", "true")

        const engineName = document.createElement("span")
        engineName.classList = "teams-table-engine-name bold-font"
        engineName.textContent = engineNameText

        // engineDiv.appendChild(engineLogo) disabled for now
        engineDiv.appendChild(engineName)
        nameDiv.appendChild(engineDiv)
    }
    row.appendChild(nameDiv);

    let posDiv = document.createElement("div");
    posDiv.classList = "teams-table-position bold-font";
    posDiv.dataset.position = pos;
    posDiv.innerText = pos;
    row.appendChild(posDiv);

    const posChangeDiv = document.createElement("div");
    posChangeDiv.className = "standings-pos-change";
    const posChangeNumber = document.createElement("span");
    posChangeNumber.className = "standings-pos-change-number";
    const posChangeIcon = document.createElement("i");
    posChangeDiv.appendChild(posChangeNumber);
    posChangeDiv.appendChild(posChangeIcon);
    setStandingsPositionChange(posChangeDiv, lastPositionChange);
    row.appendChild(posChangeDiv);

    let logoDiv = document.createElement("div");
    logoDiv.classList = "teams-table-logo";
    logoDiv.classList.add(team_dict[id] + "iconback");
    if (currentFormula === 1 && logos_disc[id]) {
        let logo = document.createElement("img");
        logo.classList = "teams-table-logo-inner";
        logo.dataset.teamid = id;
        logo.setAttribute("src", logos_disc[id]);
        logoDiv.appendChild(logo);
    }
    else {
        logoDiv.appendChild(buildTeamAbbrElement(id, "junior-team-logo-team"));
    }
    row.appendChild(logoDiv);
    row.appendChild(nameDiv);

    let teampoints = 0;

    const safePoints = (v) => {
        if (v === -1) return 0; // DNF → 0 puntos
        const n = Number.parseInt(String(v), 10);
        if (!Number.isFinite(n)) return 0;
        return Math.max(0, n);
    };

    const pickTopEntries = (pair) => {
        if (!pair || pair.length <= 2) {
            return [pair[0] || null, pair[1] || null];
        }

        const scoring = pair
            .map((entry, index) => ({
                entry,
                index,
                total: safePoints(entry?.points) + safePoints(entry?.qualifyingPoints) + safePoints(entry?.sprintPoints)
            }))
            .sort((a, b) => b.total - a.total || a.index - b.index);

        return [scoring[0]?.entry || null, scoring[1]?.entry || null];
    };

    const formatTeamPosValue = (entry, useSprint) => {
        if (!entry) return "-"
        const points = useSprint ? entry.sprintPoints : entry.points
        const pos = useSprint ? entry.sprintPos : entry.finishingPos
        if (points === -1 || pos === -1) return "DNF"
        if (pos === null || pos === undefined) return "-"
        return String(pos)
    };

    const formatTeamQualiValue = (entry, useSprint) => {
        if (!entry) return "-"
        if (useSprint) {
            return entry.sprintQualiPos !== undefined && entry.sprintQualiPos !== null
                ? String(entry.sprintQualiPos)
                : "-"
        }
        const quali = entry.qualifyingPos ?? 99
        return String(quali)
    };

    const buildTeamResultList = (entries, type, useSprint) => {
        if (!Array.isArray(entries) || entries.length === 0) return []
        if (type === "pos") {
            return entries.map((entry) => formatTeamPosValue(entry, useSprint))
        }
        if (type === "quali") {
            return entries.map((entry) => formatTeamQualiValue(entry, useSprint))
        }
        return []
    };

    // Iteramos las carreras en orden por races_ids (como antes)
    races_ids.forEach((raceId) => {
        const pair = (teamRaceMap && teamRaceMap.get(raceId)) || [];
        const isF1 = currentFormula === 1;

        if (isF1) {
            const raceDiv = document.createElement("div");
            raceDiv.classList = "teams-table-normal";

            if (pair.length > 0) {
                // Aseguramos 2 elementos (puede faltar uno) y priorizamos los que más puntúan
                const [d1, d2] = pickTopEntries(pair);

                const d1Points = d1 ? (safePoints(d1.points) + safePoints(d1.qualifyingPoints)) : 0;
                const d2Points = d2 ? (safePoints(d2.points) + safePoints(d2.qualifyingPoints)) : 0;
                const d1Pos = d1 ? (isRaceDnf(d1) ? "DNF" : d1.finishingPos) : "-";
                const d2Pos = d2 ? (isRaceDnf(d2) ? "DNF" : d2.finishingPos) : "-";

                // datasets base
                raceDiv.dataset.raceid = raceId;
                raceDiv.dataset.pointsCount = d1Points + d2Points;

                const s1pts = d1?.sprintPoints;
                const s2pts = d2?.sprintPoints;
                const s1pos = d1?.sprintPos;
                const s2pos = d2?.sprintPos;

                raceDiv.dataset.points = manage_dataset_info_team(
                    [d1Points, d2Points],
                    (typeof s1pts !== "undefined" || typeof s2pts !== "undefined") ? [s1pts ?? 0, s2pts ?? 0] : undefined,
                    "points"
                );

                raceDiv.dataset.pos = manage_dataset_info_team(
                    [d1Pos, d2Pos],
                    (s1pos == null || s2pos == null) ? undefined : [s1pos, s2pos],
                    "pos"
                );

                raceDiv.dataset.quali = manage_dataset_info_team(
                    [d1 ? d1.qualifyingPos ?? 99 : 99, d2 ? d2.qualifyingPos ?? 99 : 99],
                    undefined,
                    "quali"
                );

                raceDiv.dataset.quali1 = d1 ? d1.qualifyingPos ?? 99 : 99;
                raceDiv.dataset.quali2 = d2 ? d2.qualifyingPos ?? 99 : 99;

                raceDiv.dataset.fastlap1 = hasFastestLapMark(d1, pair) ? 1 : 0;
                raceDiv.dataset.fastlap2 = hasFastestLapMark(d2, pair) ? 1 : 0;

                // Suma de puntos de carrera
                teampoints += parseInt(raceDiv.dataset.pointsCount);

                // Sprint
                let d1SprintPoints = 0, d2SprintPoints = 0;
                let d1SprintPos = "-", d2SprintPos = "-";

                if (typeof s1pts !== "undefined") {
                    if (s1pts === -1) { d1SprintPoints = 0; d1SprintPos = "DNF"; }
                    else { d1SprintPoints = parseInt(s1pts) || 0; d1SprintPos = (typeof s1pos === "number" ? s1pos : (s1pos ?? "-")); }
                }
                if (typeof s2pts !== "undefined") {
                    if (s2pts === -1) { d2SprintPoints = 0; d2SprintPos = "DNF"; }
                    else { d2SprintPoints = parseInt(s2pts) || 0; d2SprintPos = (typeof s2pos === "number" ? s2pos : (s2pos ?? "-")); }
                }

                raceDiv.dataset.sprintpoints = d1SprintPoints + d2SprintPoints;
                raceDiv.dataset.sprintpos1 = d1SprintPos;
                raceDiv.dataset.sprintpos2 = d2SprintPos;

                teampoints += parseInt(raceDiv.dataset.sprintpoints);

                raceDiv.textContent = raceDiv.dataset[pointsOrPos];
            } else {
                raceDiv.innerText = "-";
            }

            row.appendChild(raceDiv);
        }
        else {
            const sprintDiv = document.createElement("div");
            const featureDiv = document.createElement("div");
            sprintDiv.classList = "teams-table-normal";
            featureDiv.classList = "teams-table-normal";
            sprintDiv.classList.add("sprint-result-cell");
            featureDiv.classList.add("feature-result-cell");
            sprintDiv.dataset.raceid = raceId;
            featureDiv.dataset.raceid = raceId;

            if (pair.length > 0) {
                const [d1, d2] = pickTopEntries(pair);
                const allEntries = pair;
                const wantsList = currentFormula === 3 && (pointsOrPos === "pos" || pointsOrPos === "quali");

                const sprintPoints = [d1?.sprintPoints ?? null, d2?.sprintPoints ?? null];
                const sprintPos = [d1?.sprintPos ?? null, d2?.sprintPos ?? null];
                const hasSprint = sprintPos.some(v => v !== null && v !== undefined);

                const sprintQuali = [d1?.sprintQualiPos ?? "-", d2?.sprintQualiPos ?? "-"];
                sprintDiv.dataset.quali = manage_dataset_info_team(
                    sprintQuali,
                    undefined,
                    "quali"
                );
                if (currentFormula === 3) {
                    const sprintPosList = hasSprint ? buildTeamResultList(allEntries, "pos", true) : [];
                    const sprintQualiList = buildTeamResultList(allEntries, "quali", true);
                    if (pointsOrPos === "pos") {
                        renderTeamCellList(sprintDiv, sprintPosList);
                    }
                    else if (pointsOrPos === "quali") {
                        renderTeamCellList(sprintDiv, sprintQualiList);
                    }
                }
                if (hasSprint) {
                    if (currentFormula === 3) {
                        const sprintPointsTotal = allEntries.reduce(
                            (sum, entry) => sum + safePoints(entry?.sprintPoints),
                            0
                        );
                        sprintDiv.dataset.points = sprintPointsTotal === 0 ? "" : String(sprintPointsTotal);
                    }
                    else {
                        sprintDiv.dataset.points = manage_dataset_info_team(
                            [safePoints(sprintPoints[0]), safePoints(sprintPoints[1])],
                            undefined,
                            "points"
                        );
                    }
                    sprintDiv.dataset.pos = manage_dataset_info_team(
                        [sprintPos[0] ?? "-", sprintPos[1] ?? "-"],
                        undefined,
                        "pos"
                    );
                    if (!wantsList) {
                        sprintDiv.textContent = sprintDiv.dataset[pointsOrPos];
                    }
                } else {
                    sprintDiv.textContent = "-";
                }

                const d1Points = d1 ? safePoints(d1.points) : 0;
                const d2Points = d2 ? safePoints(d2.points) : 0;
                const d1Pos = d1 ? (isRaceDnf(d1) ? "DNF" : d1.finishingPos) : "-";
                const d2Pos = d2 ? (isRaceDnf(d2) ? "DNF" : d2.finishingPos) : "-";

                const d1PointsTotal = safePoints(d1?.points) + safePoints(d1?.qualifyingPoints);
                const d2PointsTotal = safePoints(d2?.points) + safePoints(d2?.qualifyingPoints);
                if (currentFormula === 3) {
                    const featurePointsTotal = allEntries.reduce(
                        (sum, entry) =>
                            sum + safePoints(entry?.points) + safePoints(entry?.qualifyingPoints),
                        0
                    );
                    featureDiv.dataset.points = featurePointsTotal === 0 ? "" : String(featurePointsTotal);
                }
                else {
                    featureDiv.dataset.points = manage_dataset_info_team(
                        [d1PointsTotal, d2PointsTotal],
                        undefined,
                        "points"
                    );
                }
                featureDiv.dataset.pos = manage_dataset_info_team(
                    [d1Pos, d2Pos],
                    undefined,
                    "pos"
                );
                featureDiv.dataset.quali = manage_dataset_info_team(
                    [d1 ? d1.qualifyingPos ?? 99 : "-", d2 ? d2.qualifyingPos ?? 99 : "-"],
                    undefined,
                    "quali"
                );
                if (currentFormula === 3) {
                    const featurePosList = buildTeamResultList(allEntries, "pos", false);
                    const featureQualiList = buildTeamResultList(allEntries, "quali", false);
                    if (pointsOrPos === "pos") {
                        renderTeamCellList(featureDiv, featurePosList);
                    }
                    else if (pointsOrPos === "quali") {
                        renderTeamCellList(featureDiv, featureQualiList);
                    }
                }
                if (!wantsList) {
                    featureDiv.textContent = featureDiv.dataset[pointsOrPos];   
                }

                const sprintTeamPoints = hasSprint
                    ? (currentFormula === 3
                        ? allEntries.reduce(
                            (sum, entry) => sum + safePoints(entry?.sprintPoints),
                            0
                        )
                        : (safePoints(sprintPoints[0]) + safePoints(sprintPoints[1])))
                    : 0;
                const featureTeamPoints = currentFormula === 3
                    ? allEntries.reduce(
                        (sum, entry) =>
                            sum + safePoints(entry?.points) + safePoints(entry?.qualifyingPoints),
                        0
                    )
                    : (d1Points + d2Points + safePoints(d1?.qualifyingPoints) + safePoints(d2?.qualifyingPoints));
                teampoints += featureTeamPoints + sprintTeamPoints;
            } else {
                sprintDiv.textContent = "-";
                featureDiv.textContent = "-";
            }

            row.appendChild(sprintDiv);
            row.appendChild(featureDiv);
        }
    });

    const pointsGapDiv = document.createElement("div");
    pointsGapDiv.className = "standings-points-gap";
    row.appendChild(pointsGapDiv);

    let pointsDiv = document.createElement("div");
    pointsDiv.classList = "teams-table-points bold-font";
    pointsDiv.innerText = (currentFormula === 3 && teampoints === 0) ? "" : teampoints;
    row.appendChild(pointsDiv);

    data.appendChild(row);
    return { points: teampoints, row, posDiv, pointsDiv, pointsGapDiv };
}



function buildF1DriverLogoElement(teamId) {
    const customLogo = getCustomTeamLogo(teamId);
    if (customLogo) {
        const img = document.createElement("img");
        img.className = "drivers-table-logo team-custom-logo team-custom-table-logo";
        img.dataset.teamid = teamId;
        img.src = customLogo;
        return img;
    }
    let logo = document.createElement("img");
    logo.classList = "drivers-table-logo";
    logo.dataset.teamid = teamId;

    if (teamId === 1) logo.classList.add("logo-ferrari-table");
    if (teamId === 2) {
        logo = document.createElement("div");
        logo.classList = "drivers-table-logo logo-mclaren-table logo-reduce";
        logo.dataset.teamid = teamId;
    }
    if (teamId === 3) {
        logo.classList.add("logo-up-down-mid");
        if (redbullReplace !== "redbull") {
            logo.classList.add(driversTableLogosDict[redbullReplace]);
        }
    }
    if (teamId === 6) {
        if (williamsReplace === "williams") {
            logo = document.createElement("div");
            logo.classList.add("logo-williams-2026-table");
            logo.dataset.teamid = teamId;
        }
        else {
            logo = document.createElement("img");
            logo.classList = "drivers-table-logo logo-bmw-table";
            logo.dataset.teamid = teamId;
            logo.src = logos_disc[6];
        }
    }
    if (teamId === 7 && haasReplace === "toyota") {
        logo = document.createElement("div");
        logo.classList = "drivers-table-logo logo-toyota-table";
        logo.dataset.teamid = teamId;
    }
    if (teamId === 4) logo.classList.add("logo-merc-table");
    if (teamId === 7 && haasReplace !== "toyota") logo.classList.add("logo-merc-table");
    if (teamId === 5) {
        if (alpineReplace === "cadillac") {
            logo = document.createElement("img");
            logo.classList = "drivers-table-logo";
            logo.dataset.teamid = teamId;
        }
        else {
            logo = document.createElement("div");
            logo.dataset.teamid = teamId;
        }
        logo.classList.add(driversTableLogosDict[alpineReplace]);
    }
    if (teamId === 8) {
        if (["alphatauri", "visarb", "brawn", "hugo"].includes(alphaReplace)) {
            logo = document.createElement("div");
            logo.dataset.teamid = teamId;
        }
        else if (alphaReplace === "toyota") {
            logo = document.createElement("div");
            logo.classList = "drivers-table-logo";
            logo.dataset.teamid = teamId;
        }
        logo.classList.add(driversTableLogosDict[alphaReplace]);
    }
    if (teamId === 9) {
        if (["audi", "sauber"].includes(alfaReplace)) {
            logo = document.createElement("div");
            logo.classList = "drivers-table-logo";
            logo.dataset.teamid = teamId;
        }
        logo.classList.add(driversTableLogosDict[alfaReplace]);
    }
    if (teamId === 10 || teamId === 32) {
        logo.classList.add("logo-up-down-little");
        if (teamId === 10 && astonReplace !== "aston") {
            logo.classList.add(driversTableLogosDict[astonReplace]);
        }
    }
    if (teamId === 32) logo.classList.add("custom-replace");

    if (logo.tagName === "IMG") logo.src = logos_disc[teamId];
    return logo;
}

function buildDriverLogoDiv(teamId, opts = {}) {
    const {
        isF1 = currentFormula === 1,
        wrapperClass = "drivers-table-logo-div",
        juniorSizeClass = "junior-team-logo-driver",
    } = opts;

    const logoDiv = document.createElement("div");
    logoDiv.className = wrapperClass;

    if (isF1) {
        const logo = buildF1DriverLogoElement(teamId);
        logoDiv.appendChild(logo);
    }
    else {
        logoDiv.appendChild(buildTeamAbbrElement(teamId, juniorSizeClass));
    }

    if (team_dict[teamId]) {
        logoDiv.classList.add(team_dict[teamId] + "hoverback");
    }

    return logoDiv;
}

function new_addDriver(driver, races_done, odd) {
    let data = document.querySelector(".drivers-table-data");
    let row = document.createElement("div");
    row.classList = "drivers-table-row";
    if (odd) row.classList.add("odd");
    const isF1 = currentFormula === 1;

    let nameDiv = document.createElement("div");
    nameDiv.classList = "drivers-table-driver";
    let name = driver["driverName"].split(" ");
    let nameContainer = document.createElement("div");
    nameContainer.className = "name-container";
    let spanName = document.createElement("span");
    let spanLastName = document.createElement("span");
    format_name(driver["driverName"], name, spanName, spanLastName);
    spanLastName.classList.add("bold-font");
    spanLastName.dataset.teamid = driver["latestTeamId"];
    row.dataset.teamid = driver["latestTeamId"];
    nameContainer.appendChild(spanName);
    nameContainer.appendChild(spanLastName);
    nameDiv.appendChild(nameContainer);

    let posDiv = document.createElement("div");
    posDiv.classList = "drivers-table-position bold-font";
    posDiv.innerText = driver["championshipPosition"];
    row.appendChild(posDiv);

    const posChangeDiv = document.createElement("div");
    posChangeDiv.className = "standings-pos-change";
    const posChangeNumber = document.createElement("span");
    posChangeNumber.className = "standings-pos-change-number";
    const posChangeIcon = document.createElement("i");
    posChangeDiv.appendChild(posChangeNumber);
    posChangeDiv.appendChild(posChangeIcon);
    setStandingsPositionChange(posChangeDiv, driver["lastPositionChange"]);
    row.appendChild(posChangeDiv);

    const logoDiv = buildDriverLogoDiv(driver["latestTeamId"], { isF1 });
    row.appendChild(logoDiv);
    row.appendChild(nameDiv);

    let driverpoints = 0;

    races_ids.forEach(function (raceid) {
        const race = driver.races?.find(r => r.raceId === raceid);

        if (isF1) {
            let raceDiv = document.createElement("div");
            raceDiv.classList = "drivers-table-normal";

            if (races_done.includes(raceid) && race) {
                const qualiPoints = parseInt(race.qualifyingPoints) || 0;
                const racePointsRaw = parseInt(race.points);
                const featurePoints = race?.dnf
                    ? -1
                    : racePointsRaw + Math.max(0, qualiPoints);
                const hasSprintPoints = typeof race.sprintPoints !== "undefined" && race.sprintPoints !== null;
                const hasSprintPos = typeof race.sprintPos !== "undefined" && race.sprintPos !== null;

                raceDiv.dataset.pos = manage_dataset_info_driver(
                    race.finishingPos,
                    hasSprintPos ? race.sprintPos : undefined,
                    "pos"
                );
                raceDiv.dataset.points = manage_dataset_info_driver(     
                    featurePoints,
                    hasSprintPoints ? race.sprintPoints : undefined,     
                    "points"
                );
                raceDiv.dataset.fastlap = hasFastestLapMark(race, driver?.races || []) ? 1 : 0;
                raceDiv.dataset.quali = manage_dataset_info_driver(
                    race.qualifyingPos === 99 ? race.startingPos : race.qualifyingPos,
                    undefined,
                    "quali"
                );
                raceDiv.dataset.gapToWinner = race.gapToWinner;
                raceDiv.dataset.gapToPole = race.gapToPole;
                raceDiv.dataset.dotd = race.driverOfTheDay //if its true or false

                // Sprint
                if (hasSprintPos) raceDiv.dataset.sprintpos = race.sprintPos;
                if (hasSprintPoints) {
                    raceDiv.dataset.sprintpoints = race.sprintPoints;
                    if (race.sprintPoints !== -1) {
                        driverpoints += Math.max(0, parseInt(race.sprintPoints) || 0);
                    }
                }

                // Puntos carrera (ignora -1)
                driverpoints += Math.max(0, parseInt(race.points) || 0);
                driverpoints += Math.max(0, parseInt(race.qualifyingPoints) || 0);

                raceDiv.textContent = raceDiv.dataset[pointsOrPos];      
            } else {
                raceDiv.innerText = "-";
            }
            row.appendChild(raceDiv);
        }
        else {
            const sprintDiv = document.createElement("div");
            const featureDiv = document.createElement("div");
            sprintDiv.classList = "drivers-table-normal";
            featureDiv.classList = "drivers-table-normal";
            sprintDiv.classList.add("sprint-result-cell");
            featureDiv.classList.add("feature-result-cell");

            if (races_done.includes(raceid) && race) {
                const hasSprintPos = typeof race.sprintPos !== "undefined" && race.sprintPos !== null;
                const hasSprintPoints = typeof race.sprintPoints !== "undefined" && race.sprintPoints !== null;

                sprintDiv.dataset.quali = formatDriverCellValue(race.sprintQualiPos, "quali");
                if (hasSprintPos) {
                    sprintDiv.dataset.points = formatDriverCellValue(race.sprintPoints, "points");
                    sprintDiv.dataset.pos = formatDriverCellValue(race.sprintPos, "pos");
                    sprintDiv.dataset.gapToWinner = "-";
                    sprintDiv.dataset.gapToPole = "-";
                    sprintDiv.textContent = sprintDiv.dataset[pointsOrPos];
                }
                else {
                    sprintDiv.textContent = "-";
                }

                featureDiv.dataset.pos = formatDriverCellValue(race?.dnf ? -1 : race.finishingPos, "pos");
                const qualiPoints = parseInt(race.qualifyingPoints) || 0;
                const featurePoints = race?.dnf ? -1 : (parseInt(race.points) || 0) + Math.max(0, qualiPoints);
                featureDiv.dataset.points = formatDriverCellValue(featurePoints, "points");
                featureDiv.dataset.fastlap = hasFastestLapMark(race, driver?.races || []) ? 1 : 0;
                featureDiv.dataset.quali = formatDriverCellValue(
                    race.qualifyingPos === 99 ? race.startingPos : race.qualifyingPos,
                    "quali"
                );
                featureDiv.dataset.gapToWinner = race.gapToWinner ?? "-";
                featureDiv.dataset.gapToPole = race.gapToPole ?? "-";
                featureDiv.dataset.dotd = race.driverOfTheDay;
                featureDiv.textContent = featureDiv.dataset[pointsOrPos];       

                driverpoints += Math.max(0, parseInt(race.points) || 0);        
                driverpoints += Math.max(0, parseInt(race.qualifyingPoints) || 0);
                if (hasSprintPos && hasSprintPoints) {
                    driverpoints += Math.max(0, parseInt(race.sprintPoints) || 0);
                }
            } else {
                sprintDiv.textContent = "-";
                featureDiv.textContent = "-";
            }

            row.appendChild(sprintDiv);
            row.appendChild(featureDiv);
        }
    });

    const pointsGapDiv = document.createElement("div");
    pointsGapDiv.className = "standings-points-gap";
    row.appendChild(pointsGapDiv);

    let pointsDiv = document.createElement("div");
    pointsDiv.classList = "drivers-table-points bold-font";
    pointsDiv.innerText = driverpoints;
    row.appendChild(pointsDiv);

    data.appendChild(row);
    return { points: driverpoints, row, pointsDiv, pointsGapDiv };
}


function manage_dataset_info_driver(info, sprintInfo, type) {
    let race, sprint;
    if (type === "points") {
        if (parseInt(info) === 0) {
            race = ""
        }
        else if (parseInt(info) === -1) {
            race = "DNF"
        }
        else {
            race = info
        }

        if (sprintInfo === undefined) {
            sprint = ""
        }
        else if (parseInt(sprintInfo) === 0 || parseInt(sprintInfo) === -1) {
            sprint = ""
        }
        else {
            sprint = sprintInfo
        }
        let res = `${race}${(sprint !== "") ? "(" + sprint + ")" : ""}`
        return res

    }
    else if (type === "pos") {
        if (parseInt(info) === -1) {
            race = "DNF"
        }
        else {
            race = info;
        }

        if (sprintInfo === undefined || parseInt(sprintInfo) > 8 || parseInt(sprintInfo) === -1) {
            sprint = ""
        }
        else {
            sprint = sprintInfo
        }

        let res = `${race}${(sprint !== "") ? "(" + sprint + ")" : ""}`
        return res

    }
    else if (type === "quali") {
        race = info;
        return race;
    }
}

function manage_dataset_info_team(info, sprintInfo, type) {
    let race, sprint;
    if (type === "points") {
        let d1Points = (info[0] !== -1 ? info[0] : 0)
        let d2Points = (info[1] !== -1 ? info[1] : 0)
        let combinedRace = parseInt(d1Points) + parseInt(d2Points)
        let combinedSprint;
        if (sprintInfo !== undefined) {
            combinedSprint = parseInt(sprintInfo[0]) + parseInt(sprintInfo[1])
        }
        if (combinedRace === 0) {
            race = ""
        }
        else {
            race = combinedRace
        }
        if (sprintInfo === undefined || combinedSprint === 0) {
            sprint = ""
        }
        else if (combinedSprint !== 0) {
            sprint = combinedSprint
        }

        let res = `${race}${(sprint !== "") ? "(" + sprint + ")" : ""}`
        return res;
    }
    else if (type === "pos") {
        if (parseInt(info[0]) === -1) {
            info[0] = "DNF"
        }
        if (parseInt(info[1]) === -1) {
            info[1] = "DNF"
        }

        if (sprintInfo !== undefined) {
            if (parseInt(sprintInfo[0]) === -1 || parseInt(sprintInfo[0]) > 8) {
                sprintInfo[0] = ""
            }
            if (parseInt(sprintInfo[1]) === -1 || parseInt(sprintInfo[1]) > 8) {
                sprintInfo[1] = ""
            }
        }

        let res = `${info[0]}${(sprintInfo !== undefined && sprintInfo[0] !== "") ? "(" + sprintInfo[0] + ")" : ""}\n${info[1]}${(sprintInfo !== undefined && sprintInfo[1] !== "") ? "(" + sprintInfo[1] + ")" : ""}`
        return res;
    }
    else if (type === "quali") {
        let res = `${info[0]}\n${info[1]}`
        return res;
    }
}


function manageText(raceDiv) {
    if (raceDiv.innerText === "-") {
        return raceDiv
    }
    if (pointsOrPos === "points" || pointsOrPos === "pos") {
        let racePart = ""
        let sprintPart = ""
        if (raceDiv.dataset.points !== "-1") {
            if (pointsOrPos === "points") {
                racePart = raceDiv.dataset.points
            }
            else {
                racePart = raceDiv.dataset.pos
            }
        }
        else {
            racePart = "DNF"
        }
        if (raceDiv.dataset.points === "0" && pointsOrPos === "points") {
            racePart = ""
        }
        if (raceDiv.dataset.sprintpoints !== undefined) {
            if (raceDiv.dataset.sprintpoints !== "-1") {
                if (pointsOrPos === "points") {
                    sprintPart = raceDiv.dataset.sprintpoints
                }
                else {
                    sprintPart = raceDiv.dataset.sprintpos
                }
            }
            else {
                sprintPart = "DNF"
            }
        }
        if (raceDiv.dataset.sprintpoints === undefined || raceDiv.dataset.sprintpoints === "0") {
            raceDiv.innerText = racePart
        }
        else {
            raceDiv.innerText = racePart + "(" + sprintPart + ")"
        }
    }
    else if (pointsOrPos === "quali") {
        raceDiv.innerText = raceDiv.dataset.quali
    }
    else if (pointsOrPos === "gapWinner") {
        if (raceDiv.dataset.pos === "-1") {
            raceDiv.innerText = "DNF"
        }
        else {
            raceDiv.innerText = raceDiv.dataset.gapToWinner
        }
    }
    else if (pointsOrPos === "gapPole") {
        raceDiv.innerText = raceDiv.dataset.gapToPole
    }


    return raceDiv

}

function manageTeamsText(raceDiv) {
    if (raceDiv.innerText === "-") {
        return raceDiv
    }
    if (pointsOrPos === "points") {
        if (raceDiv.dataset.sprintpoints !== undefined) {
            let racePart = raceDiv.dataset.points
            let sprintPart = "(" + raceDiv.dataset.sprintpoints + ")"
            if (racePart === "0") {
                racePart = ""
            }
            if (sprintPart === "0") {
                sprintPart = ""
            }
            raceDiv.innerText = racePart + sprintPart
        }
        else {
            let racePart = raceDiv.dataset.points
            if (racePart === "0") {
                racePart = ""
            }
            raceDiv.innerText = racePart
        }
    }
    else if (pointsOrPos === "pos") {
        let d1Pos = "DNF"
        let d2Pos = "DNF"
        let d1SprPos = ""
        let d2SprPos = ""
        if (raceDiv.dataset.pos1 !== "DNF") {
            d1Pos = raceDiv.dataset.pos1
        }
        if (raceDiv.dataset.pos2 !== "DNF") {
            d2Pos = raceDiv.dataset.pos2
        }
        if (raceDiv.dataset.sprintpos1 !== undefined) {
            d1SprPos = raceDiv.dataset.sprintpos1
        }
        if (raceDiv.dataset.sprintpos2 !== undefined) {
            d2SprPos = raceDiv.dataset.sprintpos2
        }

        let text = d1Pos + "<br>" + d2Pos
        if (d1SprPos !== "" && d2SprPos !== "") {
            text = d1Pos + "(" + d1SprPos + ")" + "<br>" + d2Pos + "(" + d2SprPos + ")"
        }
        raceDiv.innerHTML = text
    }
    else if (pointsOrPos === "quali") {
        raceDiv.innerHTML = raceDiv.dataset.quali1 + "<br>" + raceDiv.dataset.quali2
    }
    else if (pointsOrPos === "gapWinner") {
        let d1, d2;
        if (raceDiv.dataset.pos1 === "DNF") {
            d1 = "DNF"
        }
        else {
            d1 = raceDiv.dataset.gapToWinner1
        }
        if (raceDiv.dataset.pos2 === "DNF") {
            d2 = "DNF"
        }
        else {
            d2 = raceDiv.dataset.gapToWinner2
        }

        raceDiv.innerHTML = d1 + "<br>" + d2
    }
    else if (pointsOrPos === "gapPole") {
        raceDiv.innerHTML = raceDiv.dataset.gapToPole1 + "<br>" + raceDiv.dataset.gapToPole2
    }
    return raceDiv
}






/**
 * Creates the year selector menu
 * @param {String} actualYear current year of the save
 */
export function generateYearsMenu(actualYear) {
    document.querySelector("#yearInput").min = actualYear;
    setCurrentSeason(actualYear);

    const yearMenu = document.querySelector("#yearMenu");
    const yearH2H = document.querySelector("#yearMenuH2H");
    yearMenu.innerHTML = "";
    yearH2H.innerHTML = "";

    // años (con data-year)
    for (let year = actualYear; year >= game_version; year--) {
        const a = document.createElement("a");
        a.textContent = String(year);
        a.className = "redesigned-dropdown-item";
        a.style.cursor = "pointer";
        a.dataset.year = String(year);                 // <- aquí
        yearMenu.appendChild(a);
        a.addEventListener("click", () => manageRecordsSelected(a));

        const a2 = document.createElement("a");
        a2.textContent = String(year);
        a2.className = "redesigned-dropdown-item";
        a2.style.cursor = "pointer";
        a2.dataset.year = String(year);
        yearH2H.appendChild(a2);
        a2.addEventListener("click", () => {
            resetH2H();
            document.querySelectorAll(".modal-team").forEach(el => el.classList.remove("d-none"));
            const yearBtnH2H = document.getElementById("yearButtonH2H");
            yearBtnH2H.querySelector("span.dropdown-label").textContent = a2.textContent;
            yearBtnH2H.dataset.year = a2.dataset.year;  // <- también lo guardo
            new Command("yearSelectedH2H", { year: a2.dataset.year }).execute();
        });
    }

    // All Time al principio (con data-year="all")
    const allTime = document.createElement("a");
    allTime.textContent = "All Time";
    allTime.className = "redesigned-dropdown-item";
    allTime.id = "allTimeRecords";
    allTime.dataset.year = "all";                   // <- clave
    yearMenu.insertBefore(allTime, yearMenu.firstChild);
    allTime.addEventListener("click", () => manageRecordsSelected(allTime));

    syncTableTypeDropdownChecks();
    syncSeriesTypeDropdownChecks();
    syncRecordsTypeDropdownChecks();
    syncYearDropdownChecks();
}



function manageRecordsSelected(forcedYearEl = null) {
    const yearMenu = document.querySelector("#yearMenu");
    const yearItems = Array.from(yearMenu.querySelectorAll("a"));
    const yearBtn = document.getElementById("yearButton");
    const typeVal = document.querySelector("#recordsTypeButton").dataset.value; 
    updateTopPanelControlsVisibility();

    // resolve seleccionado actual
    let selectedEl = forcedYearEl
        || yearItems.find(i => i.dataset.year === yearBtn.dataset.year)
        || yearItems[0];

    const isAllTime = el => el.dataset.year === "all";

    // si es standings y estaba en All Time, forzar primer año real
    if ((typeVal === "standings" || typeVal === "seasonreview" || typeVal === "sessionresults") && isAllTime(selectedEl)) {
        const firstReal = yearItems.find(i => !isAllTime(i));
        if (firstReal) selectedEl = firstReal;
    }

    if (driverOrTeams === "teams" && isAllTime(selectedEl)) {
        const firstReal = yearItems.find(i => !isAllTime(i));
        if (firstReal) selectedEl = firstReal;
    }

    // reflejar en el botón
    setYearButton(selectedEl);

    const selectedYear = selectedEl.dataset.year;
    const isCurrentYear = selectedYear === yearItems[1].dataset.year;

    if (typeVal === "standings") {
        isYearSelected = true
        manage_show_tables();
        new Command("yearSelected", { year: selectedYear, isCurrentYear, formula: currentFormula }).execute();
    }
    else if (typeVal === "seasonreview") {
        manageSeasonReview();
    }
    else if (typeVal === "sessionresults") {
        updateTopPanelControlsVisibility();
        syncSessionResultsForYear(selectedYear);
        return;
    }
    else {
        if (driverOrTeams === "teams" && ["wins", "poles", "podiums", "dotd"].includes(typeVal) && selectedYear !== "all") {
            new Command("teamRecordRequest", { type: typeVal, year: selectedYear, formula: currentFormula }).execute();
        }
        else {
            new Command("recordSelected", { type: typeVal, year: selectedYear }).execute();
        }
        manageShowRecords();
    }
}

export function refreshRecordsAfterDataChange() {
    const firstRealYear = document.querySelector('#yearMenu a[data-year]:not([data-year="all"])');
    if (!firstRealYear) return;
    manageRecordsSelected(firstRealYear);
}

function manageSeasonReview(){
    const driversTable = document.querySelector(".drivers-table")
    const teamsTable = document.querySelector(".teams-table")
    driversTable.classList.add("d-none")
    teamsTable.classList.add("d-none")
    const sessionResultsTable = document.querySelector(".session-results-table")
    if (sessionResultsTable) sessionResultsTable.classList.add("d-none")
    const recordsList = document.querySelector(".records-list")
    recordsList.classList.add("d-none")

    const seasonReviewBento = document.querySelector(".season-review-bento")    
    seasonReviewBento.classList.remove("d-none")
    updateTopPanelControlsVisibility();
    const driversTeamsPills = document.querySelector("#season_viewer .drivers-teams-pills");
    if (driversTeamsPills) driversTeamsPills.classList.add("d-none");
    const hideHistoric = document.querySelector("#season_viewer .hide-historic-drivers");
    if (hideHistoric) hideHistoric.classList.add("d-none");

    const selectedYear = document.getElementById("yearButton")?.dataset?.year;
    if (selectedYear) {
        const yearMenu = document.querySelector("#yearMenu");
        const yearItems = yearMenu ? Array.from(yearMenu.querySelectorAll("a")) : [];
        const currentYear = yearItems[1]?.dataset?.year;
        const isCurrentYear = currentYear ? (selectedYear === currentYear) : true;
        new Command("seasonReviewSelected", { year: selectedYear, isCurrentYear, formula: currentFormula }).execute();
    }
}

// ---- Records Hub: names that do not fit fall back to shorter forms (no wrapping) ----
// Drivers: full name -> surname -> three-letter code (the editable DriverCode). Teams: ellipsis.
let seasonReviewDriverCodes = {};
let seasonReviewFitObserver = null;

function driverShortCode(driverId, surname) {
    const code = seasonReviewDriverCodes[Number(driverId)];
    if (code) return String(code).toUpperCase();
    return String(surname || "").replace(/[^A-Za-zÀ-ÿ]/g, "").slice(0, 3).toUpperCase();
}

// box: the element that clips (overflow hidden); target: where the text goes
function markFitName(box, target, full, short) {
    box.classList.add("fit-name");
    box._fitName = { target, full, short };
    target.textContent = full;
}

const overflowsBox = (el) => el.scrollWidth > el.clientWidth + 1;

// Classes the fitting adds, from the mildest to the strongest
const FIT_CLASSES = ["surnames-only", "no-diff", "single-column", "scrolls", "tight"];

function cardFitBoxes(card) {
    return [...card.querySelectorAll(".fit-name")].filter((box) => box.clientWidth > 0);
}

function cardOverflows(card, selector = ".fit-name, .season-review-team-name, .bento-split-list .season-review-wins-name") {
    return [...card.querySelectorAll(selector)].some((el) => el.clientWidth > 0 && overflowsBox(el));
}

// Full names back, then the short form for the whole card if one of them does not fit
function fitCardNames(card) {
    const boxes = cardFitBoxes(card);
    boxes.forEach((box) => { box._fitName.target.textContent = box._fitName.full; });
    const shortable = boxes.filter((box) => box._fitName.short);
    if (shortable.some(overflowsBox)) {
        shortable.forEach((box) => { box._fitName.target.textContent = box._fitName.short; });
    }
}

export function fitSeasonReviewNames() {
    const grid = document.querySelector("#season_viewer .bento-grid");
    if (!grid || grid.clientWidth === 0) return;
    grid.querySelectorAll("." + FIT_CLASSES.join(", .")).forEach((el) => el.classList.remove(...FIT_CLASSES));
    grid.querySelectorAll(".fit-name").forEach((box) => { box._fitName.target.textContent = box._fitName.full; });

    // Drivers standings: first names go, then the gap column, then surnames become codes
    const driverStandings = grid.querySelector(".bento-driver-standings");
    if (driverStandings && cardOverflows(driverStandings, ".season-review-driver-name")) {
        driverStandings.classList.add("surnames-only");
        if (cardOverflows(driverStandings, ".season-review-driver-name")) driverStandings.classList.add("no-diff");
    }
    // Teams standings: the gap column goes, then the names are cut with an ellipsis
    const teamStandings = grid.querySelector(".bento-team-standings");
    if (teamStandings && cardOverflows(teamStandings, ".season-review-team-name")) teamStandings.classList.add("no-diff");

    grid.querySelectorAll(".bento-item").forEach((card) => {
        fitCardNames(card);
        if (!cardOverflows(card)) return;
        // Two-column lists that still do not fit become one column that scrolls
        const split = card.querySelector(".bento-split-list");
        if (split) {
            split.classList.add("single-column");
            // Room for the scrollbar only when the column really scrolls
            if (split.scrollHeight > split.clientHeight + 1) split.classList.add("scrolls");
            fitCardNames(card);
        }
        // Head to head: less room between the columns
        if (card.querySelector(".race-comparison, .quali-comparison")) {
            card.classList.add("tight");
            fitCardNames(card);
        }
    });
}

// The lists' heights come from their card's height, so they can only be measured once the
// Records view is on screen: filled while hidden, the cards measured 0 and the lists kept a
// fallback height that cut their last row and let them run past the card.
function refreshSeasonReviewLayout() {
    const grid = document.querySelector("#season_viewer .bento-grid");
    if (!grid || grid.clientWidth === 0) return;
    // Fold the lists first, so each card gets the height the grid gives it and not the one
    // its content stretched it to
    const lists = grid.querySelectorAll(".bento-driver-standings, .bento-team-standings, .race-comparison, .quali-comparison, .poles-comparison, .q3-comparison, .q2-comparison");
    lists.forEach((el) => { el.style.maxHeight = "0px"; if (el.matches(".race-comparison, .quali-comparison")) el.style.height = "0px"; });
    void grid.offsetHeight;
    updateDriversStandingsMaxHeight();
    updateTeamsStandingsMaxHeight();
    updateComparisonsMaxHeight();
    updateQualifyingListsMaxHeight();
    lists.forEach(snapListToRows);
    fitSeasonReviewNames();
}

// A list that scrolls shows whole rows only: its height is cut to the last row that fits
function snapListToRows(el) {
    if (!el.classList.contains("with-scrollbar")) return;
    const rows = [...el.children].filter((row) => row.offsetHeight > 0);
    if (rows.length < 2) return;
    const first = rows[0].getBoundingClientRect();
    const step = rows[1].getBoundingClientRect().top - first.top;
    const available = parseFloat(el.style.maxHeight);
    if (!(step > 0) || !(available > 0)) return;
    const visibleRows = Math.max(1, Math.floor((available - first.height) / step) + 1);
    const height = Math.ceil((visibleRows - 1) * step + first.height + (first.top - el.getBoundingClientRect().top) * 2);
    if (height >= available) return;
    el.style.maxHeight = `${height}px`;
    if (el.style.height) el.style.height = `${height}px`;
}

function watchSeasonReviewFit() {
    if (seasonReviewFitObserver || typeof ResizeObserver === "undefined") return;
    const grid = document.querySelector("#season_viewer .bento-grid");
    if (!grid) return;
    let rafId = null;
    seasonReviewFitObserver = new ResizeObserver(() => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => { rafId = null; refreshSeasonReviewLayout(); });
    });
    seasonReviewFitObserver.observe(grid);
    // The cards, and the lists inside them (they narrow when their scrollbar shows up)
    grid.querySelectorAll(".bento-item, .bento-driver-standings, .bento-team-standings, .race-comparison, .quali-comparison, .poles-comparison, .q3-comparison, .q2-comparison, .bento-standings-half")
        .forEach((el) => seasonReviewFitObserver.observe(el));
}

export function populateSeasonReview(data) {
    seasonReviewDriverCodes = data?.driverCodes || {};
    populateDriversStandingsSeasonReview(data.driversStandings, {
        events: data.events,
        pointsInfo: data.pointsInfo,
        lastRaceDoneId: data.lastRaceDoneId
    })
    populateTeamsStandingsSeasonReview(data.teamsStandings, {
        events: data.events,
        pointsInfo: data.pointsInfo,
        lastRaceDoneId: data.lastRaceDoneId
    })
    updateRoundsCounterSeasonReview(data.events)
    populateComparisonsSeasonReview(data.teamMateHeadToHead, data.teamsStandings)
    populateQualifyingAnalysisSeasonReview(data.qualifyingStageCounts)
    populateWinsDriversSeasonReview(data.winsRecords)
    populateTeamsAggregateSeasonReview((data.teamWinsTotals?.length ? data.teamWinsTotals : data.winsRecords), ".wins-teams-list", 4)
    populateTeamsAggregateSeasonReview((data.teamPolesTotals?.length ? data.teamPolesTotals : data.polesRecords), ".poles-teams-list", 4)
    populateDriverOfTheDaySeasonReview(data.driverOfTheDayCounts)
    populatePodiumsTeamsSeasonReview((data.teamPodiumsTotals?.length ? data.teamPodiumsTotals : data.podiumsRecords))
    populatePodiumsDriversSeasonReview(data.podiumsRecords)
    watchSeasonReviewFit()
    requestAnimationFrame(refreshSeasonReviewLayout)
}

function updateRoundsCounterSeasonReview(events) {
    const totalEvents = Array.isArray(events) ? events.length : 0;
    // eventos que tienen event[3] == 2
    const eventsDone = Array.isArray(events) ? events.filter(e => e[3] === 2).length : 0;
    document.querySelectorAll(".bento-title .first-number").forEach(el => {
        el.textContent = eventsDone;
    });
    document.querySelectorAll(".bento-title .second-number").forEach(el => {
        el.textContent = totalEvents;
    });
}

function populateComparisonsSeasonReview(comparisons, teamsStandings) {
    const raceComparisons = document.querySelector(".race-comparison");
    const qualiComparisons = document.querySelector(".quali-comparison");
    if (!raceComparisons || !qualiComparisons) return;

    raceComparisons.innerHTML = "";
    qualiComparisons.innerHTML = "";
    updateComparisonsMaxHeight();
    initComparisonsHeightListener();
    if (!Array.isArray(comparisons) || comparisons.length === 0) return;

    const startH2HFromSeasonReview = (driver1Id, driver2Id) => {
        const h2hPill = document.getElementById("h2hpill");
        if (h2hPill) h2hPill.click();

        const driversModePill = document.getElementById("driverspillmodal");
        if (driversModePill) driversModePill.click();

        const selectedYear = document.getElementById("yearButton")?.dataset?.year;
        const yearMenuH2H = document.getElementById("yearMenuH2H");
        queueAutoCompareDrivers(driver1Id, driver2Id);

        if (selectedYear && yearMenuH2H) {
            const yearLink = Array.from(yearMenuH2H.querySelectorAll("a"))
                .find(a => (a.dataset.year || a.textContent)?.trim() === String(selectedYear));
            if (yearLink) yearLink.click();
        }
    };

    const parseHeadToHead = (value) => {
        if (typeof value === "string") {
            const parts = value.split("-").map(x => parseInt(x, 10));
            if (parts.length === 2) {
                return parts;
            }
        }
        return [0, 0];
    };

    const getSurname = (name) => {
        const words = (name || "").trim().split(/\s+/).filter(Boolean);
        return words.length ? words[words.length - 1] : "";
    };

    const teamPositionById = new Map();
    if (Array.isArray(teamsStandings)) {
        teamsStandings.forEach((row) => {
            const teamId = Number(Array.isArray(row) ? row[0] : (row?.TeamID ?? row?.teamId));
            const pos = Number(Array.isArray(row) ? row[1] : (row?.Position ?? row?.position));
            teamPositionById.set(teamId, pos);
        });
    }

    const ordered = [...comparisons].sort((a, b) => {
        const teamA = Number(a?.teamId ?? a?.TeamID ?? a?.teamID ?? -1);
        const teamB = Number(b?.teamId ?? b?.TeamID ?? b?.teamID ?? -1);
        const posA = teamPositionById.get(teamA) ?? 999;
        const posB = teamPositionById.get(teamB) ?? 999;
        return Number(posA) - Number(posB);
    });

    const buildRow = (item, score1, score2) => {
        const teamId = Number(item?.teamId ?? item?.TeamID ?? item?.teamID ?? -1);
        const driver1Name = news_insert_space(item?.driver1Name ?? item?.Driver1Name ?? "");
        const driver2Name = news_insert_space(item?.driver2Name ?? item?.Driver2Name ?? "");
        const driver1Surname = getSurname(driver1Name);
        const driver2Surname = getSurname(driver2Name);

        const row = document.createElement("div");
        row.className = "season-review-comparison-row";

        const teamKey = team_dict[teamId];
        if (teamKey) row.classList.add(teamKey);

        const name1Div = document.createElement("div");
        name1Div.className = "season-review-comparison-name left";
        const surname1Span = document.createElement("span");
        surname1Span.className = "bold-font";
        name1Div.appendChild(surname1Span);
        row.appendChild(name1Div);

        const score1Div = document.createElement("div");
        score1Div.className = "season-review-comparison-score";
        score1Div.textContent = String(score1);
        row.appendChild(score1Div);

        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-team-logo-div"
            });
            row.appendChild(logoDiv);
        }

        const score2Div = document.createElement("div");
        score2Div.className = "season-review-comparison-score";
        score2Div.textContent = String(score2);
        row.appendChild(score2Div);

        const name2Div = document.createElement("div");
        name2Div.className = "season-review-comparison-name right";
        const surname2Span = document.createElement("span");
        surname2Span.className = "bold-font";
        name2Div.appendChild(surname2Span);
        row.appendChild(name2Div);

        const driver1Id = Number(item?.driver1Id ?? item?.Driver1ID ?? item?.Driver1Id);
        const driver2Id = Number(item?.driver2Id ?? item?.Driver2ID ?? item?.Driver2Id);
        markFitName(name1Div, surname1Span, driver1Surname, driverShortCode(driver1Id, driver1Surname));
        markFitName(name2Div, surname2Span, driver2Surname, driverShortCode(driver2Id, driver2Surname));
        if (driver1Id > 0 && driver2Id > 0) {
            row.addEventListener("click", () => startH2HFromSeasonReview(driver1Id, driver2Id));
        }

        return row;
    };

    ordered.forEach((item) => {
        let race1 = Number(item?.raceAhead1);
        let race2 = Number(item?.raceAhead2);
        if (!race1 && !race2) {
            [race1, race2] = parseHeadToHead(item?.raceHeadToHead);
        }

        let quali1 = Number(item?.qualiAhead1);
        let quali2 = Number(item?.qualiAhead2);
        if (!quali1 && !quali2) {
            [quali1, quali2] = parseHeadToHead(item?.qualiHeadToHead);
        }

        raceComparisons.appendChild(buildRow(item, race1, race2));
        qualiComparisons.appendChild(buildRow(item, quali1, quali2));
    });

    updateComparisonsMaxHeight();
}

function populateDriversStandingsSeasonReview(data, meta = {}) {
    const isF1 = currentFormula === 1;
    const standings = document.querySelector(".bento-driver-standings");
    if (!standings) return;
    standings.innerHTML = "";
    let leaderPts = data.length > 0 ? Number(data[0].Points) : 0;
    const secondPts = data.length > 1 ? Number(data[1].Points) : 0;

    let championClinched = false;
    if (isF1 && data.length > 1 && meta && Array.isArray(meta.events) && meta.events.length > 0 && meta.pointsInfo) {
        const lastRaceDoneId = Number(meta.lastRaceDoneId);
        const lastRaceIndex = meta.events.findIndex(x => Number(x?.[0]) === lastRaceDoneId);

        if (lastRaceIndex >= 0) {
            const maxRacePoints = Number(meta.pointsInfo?.twoBiggestPoints?.[0]?.[0] ?? meta.pointsInfo?.twoBiggestPoints?.[0] ?? 0);
            const pointsRemaining = getRemainingStandingsPoints(meta.events, lastRaceDoneId, meta.pointsInfo, maxRacePoints, 8).pointsRemaining;

            championClinched = (leaderPts - secondPts) > pointsRemaining;
        }
    }

    data.forEach((driver, index) => {
        const driverDiv = document.createElement("div");
        driverDiv.className = "season-review-driver";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-driver-position";
        posDiv.textContent = driver.Position;
        driverDiv.appendChild(posDiv);

        const teamId = Number(driver.TeamID ?? driver.teamId ?? driver.teamID ?? driver.TeamId ?? -1);
        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1,
                wrapperClass: "drivers-table-logo-div season-review-driver-logo-div"
            });
            driverDiv.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-driver-name";
        const nameSpan = document.createElement("span");
        const surnameSpan = document.createElement("span");
        surnameSpan.className = "bold-font";
        const fullName = news_insert_space(String(driver.DriverName ?? ""));
        const nameParts = fullName.split(" ");
        format_name(fullName, nameParts, nameSpan, surnameSpan, true);
        nameSpan.classList.add("season-review-first-name");
        nameDiv.appendChild(nameSpan);
        nameDiv.appendChild(surnameSpan);
        markFitName(nameDiv, surnameSpan, surnameSpan.textContent, driverShortCode(driver.DriverID, surnameSpan.textContent));
        driverDiv.appendChild(nameDiv);

        const pointsDiv = document.createElement("div");
        pointsDiv.className = "season-review-driver-points";
        pointsDiv.textContent = driver.Points;

        const pointsDiff = Number(driver.Points) - leaderPts;
        const diffDiv = document.createElement("div");
        diffDiv.className = "season-review-driver-points diff";
        diffDiv.textContent = index === 0 ? "" : `+${pointsDiff.toString().replace("-", "")}`;
        driverDiv.appendChild(diffDiv);

        driverDiv.appendChild(pointsDiv);

        if (index === 0 && championClinched) {
            posDiv.classList.add("champion");
            pointsDiv.classList.add("champion");
        }

        standings.appendChild(driverDiv);
    });

    //calculate heiight and console log it
    let height = standings.getBoundingClientRect().height;

    updateDriversStandingsMaxHeight();
    initDriversStandingsHeightListener();
}

function updateDriversStandingsMaxHeight() {
    const item = document.querySelector(".bento-item.item-1");
    const standings = document.querySelector(".bento-driver-standings");
    if (!item || !standings) return;

    const height = item.getBoundingClientRect().height;
    //if height is less than 60, maxHeight will be 570px
    const maxHeight = height <= 60 ? 570 : Math.max(0, Math.floor(height - 60));

    standings.style.maxHeight = `${maxHeight}px`;
    standings.style.overflowX = "hidden";
    standings.style.overflowY = "hidden";
    standings.classList.remove("with-scrollbar");
    const needsScroll = standings.scrollHeight > (standings.clientHeight + 4);
    if (needsScroll) {
        standings.style.overflowY = "auto";
        standings.classList.add("with-scrollbar");
    }
}

function initDriversStandingsHeightListener() {
    if (driversStandingsHeightListenerAttached) return;
    driversStandingsHeightListenerAttached = true;

    let rafId = null;
    window.addEventListener("resize", () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = null;
            updateDriversStandingsMaxHeight();
        });
    });
}

function updateTeamsStandingsMaxHeight() {
    const item = document.querySelector(".bento-item.item-2");
    const standings = document.querySelector(".bento-team-standings, .bento-teams-standings");
    if (!item || !standings) return;

    const height = item.getBoundingClientRect().height;
    // if height is less than 60, maxHeight will be 570px
    const maxHeight = height <= 60 ? 570 : Math.max(0, Math.floor(height - 60));

    standings.style.maxHeight = `${maxHeight}px`;
    standings.style.overflowX = "hidden";
    standings.style.overflowY = "hidden";
    standings.classList.remove("with-scrollbar");
    const needsScroll = standings.scrollHeight > (standings.clientHeight + 4);
    if (needsScroll) {
        standings.style.overflowY = "auto";
        standings.classList.add("with-scrollbar");
    }
}

function initTeamsStandingsHeightListener() {
    if (teamsStandingsHeightListenerAttached) return;
    teamsStandingsHeightListenerAttached = true;

    let rafId = null;
    window.addEventListener("resize", () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = null;
            updateTeamsStandingsMaxHeight();
        });
    });
}

function updateComparisonsMaxHeight() {
    const item = document.querySelector(".bento-item.item-4");
    if (!item) return;

    const height = item.getBoundingClientRect().height;
    // if height is less than 60, maxHeight will be 570px
    const maxHeight = height <= 60 ? 570 : Math.max(0, Math.floor(height - 60));

    document.querySelectorAll(".race-comparison, .quali-comparison").forEach((el) => {
        el.style.maxHeight = `${maxHeight}px`;
        el.style.height = `${maxHeight}px`; 
        el.style.overflowX = "hidden";
        el.style.overflowY = "hidden";
        el.classList.remove("with-scrollbar");
        const needsScroll = el.scrollHeight > (el.clientHeight + 4);
        if (needsScroll) {
            el.style.overflowY = "auto";
            el.classList.add("with-scrollbar");
        }
    });
}

function initComparisonsHeightListener() {
    if (comparisonsHeightListenerAttached) return;
    comparisonsHeightListenerAttached = true;

    let rafId = null;
    window.addEventListener("resize", () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = null;
            updateComparisonsMaxHeight();
        });
    });
}

function populateTeamsStandingsSeasonReview(data, meta = {}) {
    if (!Array.isArray(data)) return;

    const container = document.querySelector(".bento-team-standings");
    if (!container) return;

    container.innerHTML = "";
    const leaderPts = data[0][2];
    const secondPts = data.length > 1 ? Number((Array.isArray(data[1]) ? data[1][2] : (data[1]?.Points ?? data[1]?.points ?? 0))) : 0;

    let championClinched = false;
    if (currentFormula === 1 && data.length > 1 && meta && Array.isArray(meta.events) && meta.events.length > 0 && meta.pointsInfo) {
        const lastRaceDoneId = Number(meta.lastRaceDoneId);
        const lastRaceIndex = meta.events.findIndex(x => Number(x?.[0]) === lastRaceDoneId);

        if (lastRaceIndex >= 0) {
            const maxFirstPoints = Number(meta.pointsInfo?.twoBiggestPoints?.[0]?.[0] ?? meta.pointsInfo?.twoBiggestPoints?.[0] ?? 0);
            const maxSecondPoints = Number(meta.pointsInfo?.twoBiggestPoints?.[1]?.[0] ?? meta.pointsInfo?.twoBiggestPoints?.[1] ?? 0);
            const maxTeamRacePoints = maxFirstPoints + maxSecondPoints;
            const pointsRemaining = getRemainingStandingsPoints(meta.events, lastRaceDoneId, meta.pointsInfo, maxTeamRacePoints, 15).pointsRemaining;

            championClinched = (Number(leaderPts) - Number(secondPts)) > pointsRemaining;
        }
    }

    data.forEach((team, index) => {
        const teamObj = Array.isArray(team) ? {
            TeamID: team[0],
            Position: team[1],
            Points: team[2]
        } : team;

        const teamDiv = document.createElement("div");
        teamDiv.className = "season-review-team";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-team-position";
        posDiv.textContent = teamObj.Position ?? teamObj.position ?? "";
        teamDiv.appendChild(posDiv);

        const teamId = Number(teamObj.TeamID ?? teamObj.teamId ?? teamObj.teamID ?? teamObj.TeamId ?? -1);
        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-team-logo-div"
            });
            teamDiv.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-team-name bold-font";
        nameDiv.textContent = formatTeamNameForDisplay(combined_dict[teamId] || "");
        teamDiv.appendChild(nameDiv);

        const pointsDiv = document.createElement("div");
        pointsDiv.className = "season-review-team-points";
        pointsDiv.textContent = teamObj.Points ?? teamObj.points ?? "";
        
        const pointsDiff = Number(teamObj.Points) - leaderPts;
        const diffDiv = document.createElement("div");
        diffDiv.className = "season-review-team-points diff";
        diffDiv.textContent = index === 0 ? "" : `+${pointsDiff.toString().replace("-", "")}`;
        teamDiv.appendChild(diffDiv);
        
        teamDiv.appendChild(pointsDiv);

        const position = Number(posDiv.textContent);
        if (position === 1 && championClinched) {
            posDiv.classList.add("champion");
            pointsDiv.classList.add("champion");
        }

        container.appendChild(teamDiv);
    });

    updateTeamsStandingsMaxHeight();
    initTeamsStandingsHeightListener();
}

function populateQualifyingAnalysisSeasonReview(data) {
    const polesContainer = document.querySelector(".poles-comparison");
    const q3Container = document.querySelector(".q3-comparison");
    const q2Container = document.querySelector(".q2-comparison");
    if (!polesContainer || !q3Container || !q2Container) return;

    polesContainer.innerHTML = "";
    q3Container.innerHTML = "";
    q2Container.innerHTML = "";
    if (!Array.isArray(data) || data.length === 0) return;

    const getSurname = (name) => {
        const words = (name || "").trim().split(/\s+/).filter(Boolean);
        return words.length ? words[words.length - 1] : "";
    };

    const buildRow = (entry, position, count) => {
        const teamId = Number(entry?.teamId ?? entry?.TeamID ?? entry?.teamID ?? -1);
        const fullName = news_insert_space(entry?.name ?? entry?.DriverName ?? "");
        const surname = getSurname(fullName);

        const row = document.createElement("div");
        row.className = "season-review-qualifying-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-qualifying-position";
        posDiv.textContent = String(position);
        row.appendChild(posDiv);

        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-driver-logo-div"
            });
            row.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-qualifying-name";
        const surnameSpan = document.createElement("span");
        surnameSpan.className = "bold-font";
        nameDiv.appendChild(surnameSpan);
        markFitName(nameDiv, surnameSpan, surname, driverShortCode(entry?.id, surname));
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-qualifying-count";
        countDiv.textContent = String(count);
        row.appendChild(countDiv);

        return row;
    };

    const byKey = (key) => {
        return [...data].filter((d) => (Number(d?.[key]) || 0) > 0).sort((a, b) => {
            const av = Number(a?.[key]) || 0;
            const bv = Number(b?.[key]) || 0;
            if (bv !== av) return bv - av;
            return String(a?.name ?? "").localeCompare(String(b?.name ?? ""));
        });
    };

    const poles = byKey("poleCount");
    const q3s = byKey("q3Count");
    const q2s = byKey("q2Count");

    poles.forEach((d, idx) => polesContainer.appendChild(buildRow(d, idx + 1, Number(d?.poleCount) || 0)));
    q3s.forEach((d, idx) => q3Container.appendChild(buildRow(d, idx + 1, Number(d?.q3Count) || 0)));
    q2s.forEach((d, idx) => q2Container.appendChild(buildRow(d, idx + 1, Number(d?.q2Count) || 0)));

    updateQualifyingListsMaxHeight();
    initQualifyingListsHeightListener();
}

function updateQualifyingListsMaxHeight() {
    const item = document.querySelector(".bento-item.item-3");
    if (!item) return;

    const height = item.getBoundingClientRect().height;
    //if height is less than 60, maxHeight will be 250px
    const maxHeight = height < 60 ? 250 : Math.max(0, Math.floor(height - 60));

    document.querySelectorAll(".poles-comparison, .q3-comparison, .q2-comparison").forEach((el) => {
        el.style.maxHeight = `${maxHeight}px`;
        el.style.overflowX = "hidden";
        el.style.overflowY = "hidden";
        el.classList.remove("with-scrollbar");
        const needsScroll = el.scrollHeight > (el.clientHeight + 4);
        if (needsScroll) {
            el.style.overflowY = "auto";
            el.classList.add("with-scrollbar");
        }
    });
}

function initQualifyingListsHeightListener() {
    if (qualifyingHeightListenerAttached) return;
    qualifyingHeightListenerAttached = true;

    let rafId = null;
    window.addEventListener("resize", () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = null;
            updateQualifyingListsMaxHeight();
        });
    });
}

function populateWinsDriversSeasonReview(data) {
    const container = document.querySelector(".wins-drivers-list");
    if (!container) return;

    container.innerHTML = "";
    if (!Array.isArray(data) || data.length === 0) return;

    const ordered = [...data]
        .filter(r => Number(r?.value) > 0)
        .sort((a, b) => (Number(b?.value) || 0) - (Number(a?.value) || 0));

    ordered.forEach((record, idx) => {
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const teamId = Number(record?.teamId ?? -1);
        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-driver-logo-div"
            });
            row.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name";
        const fullName = news_insert_space(record?.name ?? "");
        const surname = fullName.split(" ").pop();
        const nameSpan = document.createElement("span");
        nameSpan.textContent = fullName.replace(surname, "");
        const surnameSpan = document.createElement("span");
        surnameSpan.textContent = surname;
        surnameSpan.className = "bold-font";
        nameDiv.appendChild(nameSpan);
        nameDiv.appendChild(surnameSpan);
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(record?.value ?? 0);
        row.appendChild(countDiv);

        container.appendChild(row);
    });

    updateWinsDriversListMaxHeight();
    initWinsDriversListHeightListener();
}

function updateWinsDriversListMaxHeight() {
    const item = document.querySelector(".bento-item.item-5");
    const list = document.querySelector(".wins-drivers-list");
    if (!item || !list) return;

    const height = item.getBoundingClientRect().height;
    //if height is less than 60, maxHeight will be 300px
    const maxHeight = height < 60 ? 300 : Math.max(0, Math.floor(height - 60));

    list.style.maxHeight = `${maxHeight}px`;
    list.style.overflowX = "hidden";
    list.style.overflowY = "hidden";
    const needsScroll = list.scrollHeight > (list.clientHeight + 4);
    if (needsScroll) {
        list.style.overflowY = "auto";
    }
}

function initWinsDriversListHeightListener() {
    if (winsHeightListenerAttached) return;
    winsHeightListenerAttached = true;

    let rafId = null;
    window.addEventListener("resize", () => {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = null;
            updateWinsDriversListMaxHeight();
        });
    });
}

function formatTeamNameForDisplay(teamName, { upper = false } = {}) {
    const raw = String(teamName ?? "").trim();
    const rawUpper = raw.toUpperCase();
    const shortened = rawUpper === "VISA CASHAPP RB" ? "VCARB" : raw;
    return upper ? shortened.toUpperCase() : shortened;
}

function addSeasonReviewPhantomRows(container, targetCount = 4) {
    if (!container) return;
    const currentCount = container.children.length;
    for (let i = currentCount; i < targetCount; i++) {
        const phantom = document.createElement("div");
        phantom.className = "season-review-wins-row phantom-row";
        container.appendChild(phantom);
    }
}

function populateTeamsAggregateSeasonReview(driverRecords, containerSelector, limit = 4) {
    const container = document.querySelector(containerSelector);
    if (!container) return;

    container.innerHTML = "";
    if (!Array.isArray(driverRecords) || driverRecords.length === 0) {
        addSeasonReviewPhantomRows(container, 4);
        return;
    }

    const totalsByTeamId = new Map();

    driverRecords.forEach((rec) => {
        const teamId = Number(rec?.teamId ?? -1);
        const value = Number(rec?.value ?? 0);
        if (teamId === -1) return;
        if (value <= 0) return;
        totalsByTeamId.set(teamId, (totalsByTeamId.get(teamId) || 0) + value);
    });

    const ordered = [...totalsByTeamId.entries()]
        .map(([teamId, value]) => ({ teamId: Number(teamId), value: Number(value) }))
        .sort((a, b) => (b.value - a.value) || String(combined_dict[a.teamId] || "").localeCompare(String(combined_dict[b.teamId] || "")))
        .slice(0, limit);

    ordered.forEach((team, idx) => {
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const logoDiv = buildDriverLogoDiv(team.teamId, {
            isF1: true,
            wrapperClass: "drivers-table-logo-div season-review-team-logo-div"
        });
        row.appendChild(logoDiv);

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name bold-font";
        const teamName = combined_dict[team.teamId] || "";
        nameDiv.textContent = formatTeamNameForDisplay(teamName, { upper: true });
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(team.value);
        row.appendChild(countDiv);

        container.appendChild(row);
    });

    addSeasonReviewPhantomRows(container, 4);
}

function populateDriverOfTheDaySeasonReview(data) {
    const left = document.querySelector(".dotd-drivers-half-1");
    const right = document.querySelector(".dotd-drivers-half-2");
    if (!left || !right) return;

    left.innerHTML = "";
    right.innerHTML = "";
    if (!Array.isArray(data) || data.length === 0) {
        addSeasonReviewPhantomRows(left, 4);
        addSeasonReviewPhantomRows(right, 4);
        return;
    }

    const ordered = [...data]
        .filter(d => Number(d?.count) > 0)
        .sort((a, b) => (Number(b?.count) || 0) - (Number(a?.count) || 0));

    const top = ordered.slice(0, 8);
    top.forEach((d, idx) => {
        const half = idx < 4 ? left : right;
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const teamId = Number(d?.teamId ?? -1);
        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-driver-logo-div"
            });
            row.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name";
        const fullName = news_insert_space(d?.name ?? "");
        const surname = fullName.split(" ").pop();
        const surnameSpan = document.createElement("span");
        surnameSpan.className = "bold-font";
        nameDiv.appendChild(surnameSpan);
        markFitName(nameDiv, surnameSpan, surname, driverShortCode(d?.id, surname));
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(d?.count ?? 0);
        row.appendChild(countDiv);

        half.appendChild(row);
    });

    addSeasonReviewPhantomRows(left, 4);
    addSeasonReviewPhantomRows(right, 4);
}

function computeTeamTotalsFromDriverRecords(driverRecords) {
    const totalsByTeamId = new Map();

    (driverRecords || []).forEach((rec) => {
        const teamId = Number(rec?.teamId ?? -1);
        const value = Number(rec?.value ?? 0);
        if (teamId === -1) return;
        if (value <= 0) return;
        totalsByTeamId.set(teamId, (totalsByTeamId.get(teamId) || 0) + value);
    });

    return [...totalsByTeamId.entries()]
        .map(([teamId, value]) => ({ teamId: Number(teamId), value: Number(value) }))
        .sort((a, b) => (b.value - a.value) || String(combined_dict[a.teamId] || "").localeCompare(String(combined_dict[b.teamId] || "")));
}

function populateWinsTeamsSeasonReview(winsRecords) {
    const left = document.querySelector(".wins-teams-half-1");
    const right = document.querySelector(".wins-teams-half-2");
    if (!left || !right) return;

    left.innerHTML = "";
    right.innerHTML = "";

    const ordered = computeTeamTotalsFromDriverRecords(winsRecords).slice(0, 8);

    ordered.forEach((team, idx) => {
        const half = idx < 4 ? left : right;
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const logoDiv = buildDriverLogoDiv(team.teamId, {
            isF1: true,
            wrapperClass: "drivers-table-logo-div season-review-team-logo-div"
        });
        row.appendChild(logoDiv);

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name bold-font";
        nameDiv.textContent = formatTeamNameForDisplay(combined_dict[team.teamId] || "", { upper: true });
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(team.value);
        row.appendChild(countDiv);

        half.appendChild(row);
    });
}

function populatePodiumsTeamsSeasonReview(podiumsRecords) {
    const left = document.querySelector(".podiums-teams-half-1");
    const right = document.querySelector(".podiums-teams-half-2");
    if (!left || !right) return;

    left.innerHTML = "";
    right.innerHTML = "";

    const ordered = computeTeamTotalsFromDriverRecords(podiumsRecords).slice(0, 8);

    ordered.forEach((team, idx) => {
        const half = idx < 4 ? left : right;
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const logoDiv = buildDriverLogoDiv(team.teamId, {
            isF1: true,
            wrapperClass: "drivers-table-logo-div season-review-team-logo-div"
        });
        row.appendChild(logoDiv);

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name bold-font";
        nameDiv.textContent = formatTeamNameForDisplay(combined_dict[team.teamId] || "", { upper: true });
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(team.value);
        row.appendChild(countDiv);

        half.appendChild(row);
    });

    addSeasonReviewPhantomRows(left, 4);
    addSeasonReviewPhantomRows(right, 4);
}

function populatePodiumsDriversSeasonReview(podiumsRecords) {
    const left = document.querySelector(".podiums-drivers-half-1");
    const right = document.querySelector(".podiums-drivers-half-2");
    if (!left || !right) return;

    left.innerHTML = "";
    right.innerHTML = "";
    if (!Array.isArray(podiumsRecords) || podiumsRecords.length === 0) {
        addSeasonReviewPhantomRows(left, 4);
        addSeasonReviewPhantomRows(right, 4);
        return;
    }

    const ordered = [...podiumsRecords]
        .filter(r => Number(r?.value) > 0)
        .sort((a, b) => (Number(b?.value) || 0) - (Number(a?.value) || 0))
        .slice(0, 8);

    ordered.forEach((record, idx) => {
        const half = idx < 4 ? left : right;
        const row = document.createElement("div");
        row.className = "season-review-wins-row";

        const posDiv = document.createElement("div");
        posDiv.className = "season-review-wins-position";
        posDiv.textContent = String(idx + 1);
        row.appendChild(posDiv);

        const teamId = Number(record?.teamId ?? -1);
        if (teamId !== -1) {
            const logoDiv = buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div season-review-driver-logo-div"
            });
            row.appendChild(logoDiv);
        }

        const nameDiv = document.createElement("div");
        nameDiv.className = "season-review-wins-name";
        const fullName = news_insert_space(record?.name ?? "");
        const surname = fullName.split(" ").pop();
        const surnameSpan = document.createElement("span");
        surnameSpan.className = "bold-font";
        nameDiv.appendChild(surnameSpan);
        markFitName(nameDiv, surnameSpan, surname, driverShortCode(record?.id, surname));
        row.appendChild(nameDiv);

        const countDiv = document.createElement("div");
        countDiv.className = "season-review-wins-count";
        countDiv.textContent = String(record?.value ?? 0);
        row.appendChild(countDiv);

        half.appendChild(row);
    });

    addSeasonReviewPhantomRows(left, 4);
    addSeasonReviewPhantomRows(right, 4);
}

document.querySelector(".bento-grid .item-1").addEventListener("click", () => {
    const driversTablePill = document.querySelector("#driverspill");
    if (driversTablePill) driversTablePill.click();
    const standingsPill = document.querySelector("#standingspill");
    if (standingsPill) standingsPill.click();
});

document.querySelector(".bento-grid .item-2").addEventListener("click", () => {
    const teamsTablePill = document.querySelector("#teamspill");
    if (teamsTablePill) teamsTablePill.click();
    const standingsPill = document.querySelector("#standingspill");
    if (standingsPill) standingsPill.click();
});

document.querySelector(".bento-grid .item-10").addEventListener("click", () => {
    const teamsTablePill = document.querySelector("#teamspill");
    if (teamsTablePill) teamsTablePill.click();
    const polesPill = document.querySelector("#polespill");
    if (polesPill) polesPill.click();
});

document.querySelector(".bento-grid .item-3").addEventListener("click", () => {
    const driversTablePill = document.querySelector("#driverspill");
    if (driversTablePill) driversTablePill.click();
    const polesPill = document.querySelector("#polespill");
    if (polesPill) polesPill.click();
});

document.querySelector(".bento-grid .item-6").addEventListener("click", () => {
    const teamsTablePill = document.querySelector("#teamspill");
    if (teamsTablePill) teamsTablePill.click();
    const winsPill = document.querySelector("#winspill");
    if (winsPill) winsPill.click();
});

document.querySelector(".bento-grid .item-5").addEventListener("click", () => {
    const driversTablePill = document.querySelector("#driverspill");
    if (driversTablePill) driversTablePill.click();
    const winsPill = document.querySelector("#winspill");
    if (winsPill) winsPill.click();
});

document.querySelector(".bento-grid .item-8").addEventListener("click", () => {
    const teamsTablePill = document.querySelector("#teamspill");
    if (teamsTablePill) teamsTablePill.click();
    const podiumPill = document.querySelector("#podiumspill");
    if (podiumPill) podiumPill.click();
});

document.querySelector(".bento-grid .item-7").addEventListener("click", () => {
    const driversTablePill = document.querySelector("#driverspill");
    if (driversTablePill) driversTablePill.click();
    const dotdPill = document.querySelector("#dotdpill");
    if (dotdPill) dotdPill.click();
});


document.querySelector(".bento-grid .item-9").addEventListener("click", () => {
    const driversTablePill = document.querySelector("#driverspill");
    if (driversTablePill) driversTablePill.click();
    const podiumPill = document.querySelector("#podiumspill");
    if (podiumPill) podiumPill.click();
});

function manageShowRecords() {
    const driversTable = document.querySelector(".drivers-table")
    const teamsTable = document.querySelector(".teams-table")
    driversTable.classList.add("d-none")
    teamsTable.classList.add("d-none")
    const seasonReviewBento = document.querySelector(".season-review-bento")
    seasonReviewBento.classList.add("d-none")
    const sessionResultsTable = document.querySelector(".session-results-table")
    if (sessionResultsTable) sessionResultsTable.classList.add("d-none")

    const recordsList = document.querySelector(".records-list")
    recordsList.classList.remove("d-none")
    recordsList.innerHTML = ""
    updateTopPanelControlsVisibility();
}

function showSessionResultsTable() {
    const driversTable = document.querySelector(".drivers-table")
    const teamsTable = document.querySelector(".teams-table")
    const seasonReviewBento = document.querySelector(".season-review-bento")
    const recordsList = document.querySelector(".records-list")
    const sessionResultsTable = document.querySelector(".session-results-table")

    if (driversTable) driversTable.classList.add("d-none")
    if (teamsTable) teamsTable.classList.add("d-none")
    if (seasonReviewBento) seasonReviewBento.classList.add("d-none")
    if (recordsList) recordsList.classList.add("d-none")
    if (sessionResultsTable) sessionResultsTable.classList.remove("d-none")

    updateTopPanelControlsVisibility();
}

function getSessionResultsQualiGridPosition(row) {
    const explicitGridPosition = Number(row?.gridPosition);
    if (explicitGridPosition > 0) return explicitGridPosition;

    const qualifyingPos = Number(row?.pos);
    const gridPenalty = Number(row?.gridPenalty);
    const computedGridPosition = gridPenalty > 0 ? 0 : qualifyingPos;
    return computedGridPosition > 0 ? computedGridPosition : 0;
}

export function onSessionResultsFetched(data) {
    sessionResultsLastFetched = data;
    const meta = data?.meta || {};
    const headerMain = document.querySelector(".session-results-title-main");
    const headerSession = document.querySelector(".session-results-title-session");
    const headerRound = document.querySelector(".session-results-title-round");
    const titleEl = document.querySelector(".session-results-title");
    const editToggle = document.getElementById("sessionResultsEditToggle");
    const recordsButton = document.getElementById("recordsTypeButton");
    
    if (headerMain && headerSession) {
        const year = String(data?.year ?? "").trim();
        const trackId = meta?.trackId;
        const gpNameRaw = getGpDisplayName(trackId);
        const gpNameRawStr = String(gpNameRaw || "").trim();
        let gpName = gpNameRawStr;
        if (/\bgrand prix\b/i.test(gpNameRawStr)) {
            gpName = gpNameRawStr;
        }
        else if (/\bgp\b/i.test(gpNameRawStr)) {
            gpName = gpNameRawStr.replace(/\bgp\b/ig, "Grand Prix");
        }
        else {
            gpName = `${gpNameRawStr} Grand Prix`;
        }
        gpName = gpName.trim();

        const weekendType = meta?.weekendType;
        const sessionKey = String(data?.sessionKey ?? meta?.sessionKey ?? "").trim();
        const sessionLabel = getSessionOptionsForWeekend(weekendType).find(o => o.key === sessionKey)?.label
            || sessionKey
            || "";

        headerMain.textContent = `${year} ${gpName}`.trim();
        headerSession.textContent = String(sessionLabel);
    }
    if (recordsButton) {
        const label = recordsButton.querySelector("span.dropdown-label");
        if (label) {
            label.textContent = getGpDisplayName(meta?.trackId);
        }
        recordsButton.dataset.value = "sessionresults";
    }
    if (headerRound) {
        const yearKey = String(data?.year ?? "").trim();
        const events = sessionResultsEventsCache.get(yearKey) || [];
        const raceId = Number(data?.raceId ?? meta?.raceId);
        const total = events.length;
        const idx = events.findIndex(e => Number(e[0]) === raceId);
        headerRound.textContent = (total > 0 && idx >= 0) ? `ROUND ${idx + 1}/${total}` : "";
    }

    if (titleEl) {
        const trackId = Number(meta?.trackId);
        const trackCode = races_names?.[trackId];
        const flagKey = trackCode ? `${String(trackCode).toLowerCase()}0` : null;
        const flagPath = flagKey ? codes_dict?.[flagKey] : null;
        const useTallFlagHeader = ["HUN", "NED", "UAE"].includes(String(trackCode || "").toUpperCase());
        titleEl.style.setProperty(
            "--session-results-flag-bg",
            flagPath ? `url("${String(flagPath)}")` : "none"
        );
        titleEl.classList.toggle("session-results-title-tall-flag", useTallFlagHeader);
    }

    document.querySelectorAll(".session-results-table .session-results-rows .session-results-row").forEach((el) => el.remove());

    const rawResults = data?.results ?? data;
    const results = Array.isArray(rawResults) ? rawResults : [];
    const sessionKeyLower = String(data?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    const isMainRaceSession = sessionKeyLower === "race";
    const isRaceSession = sessionKeyLower === "race" || sessionKeyLower === "sprintrace";
    const isQualiSession = sessionKeyLower === "quali" || sessionKeyLower === "sprintquali";
    const isPracticeSession = sessionKeyLower === "fp" || sessionKeyLower === "fp1" || sessionKeyLower === "fp2" || sessionKeyLower === "fp3";
    const isEditableResultsSession = isMainRaceSession || sessionKeyLower === "sprintrace";
    const isEditRace = sessionResultsEditMode && isEditableResultsSession;
    const dotdDriverId = Number(meta?.dotdDriverId);
    const showPointsColumn = !isPracticeSession && (!isQualiSession || Number(meta?.hasPolePositionPoints) === 1);
    const hasQualiGrid = isQualiSession && results.some((r) => getSessionResultsQualiGridPosition(r) > 0);

    if (!isEditableResultsSession && sessionResultsEditMode) {
        sessionResultsEditMode = false;
        manageSaveButton(false);
    }
    if (editToggle) editToggle.classList.toggle("d-none", !isEditableResultsSession);
    if (editToggle) {
        const label = editToggle.querySelector("span");
        if (label) label.textContent = sessionResultsEditMode && isMainRaceSession ? "Cancel" : "Edit";
    }
    updateTopPanelControlsVisibility();
    syncSessionResultsSessionStepButton();

    const sessionResultsTable = document.querySelector(".session-results-table");
    const hasGrid = results.some((r) => {
        const grid = Number(r?.grid);
        return grid > 0;
    });
    const hasTime = results.some((r) => {
        const time = Number(r?.time);
        return time > 0;
    });

    if (sessionResultsTable) {
        sessionResultsTable.classList.toggle("no-grid", !hasGrid);
        sessionResultsTable.classList.toggle("no-time", !hasTime);
        sessionResultsTable.classList.toggle("is-quali", isQualiSession);
        sessionResultsTable.classList.toggle("is-practice", isPracticeSession);
        sessionResultsTable.classList.toggle("is-edit", isEditRace);
        sessionResultsTable.classList.toggle("is-compact", sessionResultsCompactMode);
        sessionResultsTable.classList.toggle("no-points", !showPointsColumn);
        sessionResultsTable.classList.toggle("has-quali-grid", hasQualiGrid);
    }

    const leaderRow = results.find(r => Number(r?.pos) === 1) || results[0] || null;
    const leaderTime = leaderRow ? Number(leaderRow?.time) : null;
    const leaderLaps = leaderRow ? Number(leaderRow?.laps) : null;

    const fastestLapBest = results
        .map(r => Number(r?.fastestLap))
        .filter(v => v > 0)
        .reduce((min, v) => (min == null || v < min ? v : min), null);

    const q1Best = results
        .map(r => Number(r?.q1FastestLap))
        .filter(v => v > 0)
        .reduce((min, v) => (min == null || v < min ? v : min), null);
    const q2Best = results
        .map(r => Number(r?.q2FastestLap))
        .filter(v => v > 0)
        .reduce((min, v) => (min == null || v < min ? v : min), null);
    const q3Best = results
        .map(r => Number(r?.q3FastestLap))
        .filter(v => v > 0)
        .reduce((min, v) => (min == null || v < min ? v : min), null);

    results.forEach((row, idx) => {
        const sessionResultRow = document.createElement("div");
        sessionResultRow.className = "session-results-row";
        if (idx % 2 === 1) sessionResultRow.classList.add("odd");
        if (row?.driverId != null) sessionResultRow.dataset.driverid = String(row.driverId);
        sessionResultRow.dataset.dnf = Number(row?.dnf) === 1 ? "1" : "0";

        const dragDiv = document.createElement("div");
        dragDiv.className = "session-results-drag session-results-cell";
        const dragIcon = document.createElement("div");
        dragIcon.className = "session-results-drag-icon";
        dragDiv.appendChild(dragIcon);
        if (!isEditRace) {
            dragDiv.classList.add("hidden");
        } else {
            dragDiv.classList.add("session-results-drag-handle");
            const finishDrag = () => {
                sessionResultRow.classList.remove("dragging");
                sessionResultsDraggedRow = null;
                if (sessionResultsDragRaf) {
                    cancelAnimationFrame(sessionResultsDragRaf);
                    sessionResultsDragRaf = 0;
                }
                const container = document.querySelector(".session-results-table .session-results-rows");
                if (container) {
                    reindexRaceEditPositions(container);
                    updateRaceEditPoints();
                }
            };
            // Tauri handles native drops on Windows. Capture on the stable parent as rows move.
            dragDiv.draggable = !IS_DESKTOP;
            dragDiv.addEventListener(IS_DESKTOP ? "pointerdown" : "dragstart", (e) => {
              if (IS_DESKTOP) {
                if (e.button !== 0 || sessionResultsDraggedRow) return;
                e.preventDefault();
                rowsContainer.setPointerCapture(e.pointerId);
                rowsContainer.addEventListener("lostpointercapture", finishDrag, { once: true });
              } else {
                e.dataTransfer.effectAllowed = "move";
                e.dataTransfer.setData("text/plain", "");
                dragDiv.addEventListener("dragend", finishDrag, { once: true });
              }
              sessionResultsDraggedRow = sessionResultRow;
              sessionResultRow.classList.add("dragging");
            });
        }
        sessionResultRow.appendChild(dragDiv);

        const posDiv = document.createElement("div");
        posDiv.className = "session-results-position";
        posDiv.classList.add("session-results-cell");
        const pos = Number(row?.pos);
        posDiv.textContent = String(pos);
        if (pos === 1) sessionResultRow.classList.add("leader");
        if (pos === 1) posDiv.classList.add("champion");
        else if (pos === 2) posDiv.classList.add("second");
        else if (pos === 3) posDiv.classList.add("third");
        if (isQualiSession) {
            const q2CutPos = custom_team ? 16 : 15;
            if (pos === q2CutPos) sessionResultRow.classList.add("quali-cut-q2");
            if (pos === 10) sessionResultRow.classList.add("quali-cut-q3");
        }
        sessionResultRow.appendChild(posDiv);

        const gainedLostDiv = document.createElement("div");
        gainedLostDiv.className = "session-results-gained-lost";
        gainedLostDiv.classList.add("session-results-cell");
        const gainedLostNumber = document.createElement("span");
        gainedLostNumber.className = "session-results-gained-lost-number";
        const gainedLostIcon = document.createElement("i");
        gainedLostDiv.appendChild(gainedLostNumber);
        gainedLostDiv.appendChild(gainedLostIcon);

        const grid = Number(row?.grid);
        const gained = grid - pos;
        if (gained > 0) {
            gainedLostNumber.textContent = `${gained}`;
            gainedLostIcon.className = "bi bi-caret-up-fill";
            gainedLostDiv.classList.add("up");
        }
        else if (gained < 0) {
            gainedLostNumber.textContent = `${-gained}`;
            gainedLostIcon.className = "bi bi-caret-down-fill";
            gainedLostDiv.classList.add("down");
        }
        else {
            gainedLostNumber.textContent = "";
            gainedLostIcon.className = "bi bi-dash";
            gainedLostDiv.classList.add("neutral");
        }
        if (!hasGrid) gainedLostDiv.classList.add("hidden");
        sessionResultRow.appendChild(gainedLostDiv);

        const driverDiv = document.createElement("div");
        driverDiv.className = "session-results-driver-name";
        driverDiv.classList.add("session-results-cell");
        const nat = String(row?.nationality ?? "").trim();
        if (nat) {
            const img = document.createElement("img");
            img.className = "session-results-nationality-flag";
            img.alt = nat;
            img.loading = "lazy";
            img.decoding = "async";
            img.src = getFlagUrl(nat);
            driverDiv.appendChild(img);
        }
        const driverName = String(row?.name ?? "");
        const nameParts = driverName.split(" ");
        const nameSpan = document.createElement("span");
        nameSpan.className = "session-results-first-name";
        const surnameSpan = document.createElement("span");
        surnameSpan.className = "bold-font session-results-surname";
        format_name(driverName, nameParts, nameSpan, surnameSpan);
        surnameSpan.textContent = String(surnameSpan.textContent || "").toUpperCase();
        driverDiv.appendChild(nameSpan);
        driverDiv.appendChild(surnameSpan);
        if (isEditRace && isMainRaceSession) {
            // While editing, every driver gets a DotD chip; the selected one is the Driver of the Day
            const rowDriverId = Number(row?.driverId);
            const dotdChip = document.createElement("span");
            dotdChip.className = "session-results-dotd session-results-dotd-choice";
            dotdChip.textContent = "DotD";
            dotdChip.title = "Set as Driver of the Day";
            dotdChip.dataset.driverid = String(rowDriverId);
            dotdChip.classList.toggle("selected", rowDriverId === Number(sessionResultsEditDotdId));
            dotdChip.addEventListener("click", (e) => {
                e.stopPropagation();
                sessionResultsEditDotdId = rowDriverId;
                document.querySelectorAll(".session-results-dotd-choice").forEach((chip) => {
                    chip.classList.toggle("selected", Number(chip.dataset.driverid) === rowDriverId);
                });
            });
            driverDiv.appendChild(dotdChip);
        }
        else if (isMainRaceSession && dotdDriverId > 0 && Number(row?.driverId) === dotdDriverId) {
            const dotdSpan = document.createElement("span");
            dotdSpan.className = "session-results-dotd";
            dotdSpan.textContent = "DotD";
            driverDiv.appendChild(dotdSpan);
        }

        sessionResultRow.appendChild(driverDiv);

        const teamId = Number(row?.teamId ?? -1);
        const teamDiv = document.createElement("div");
        teamDiv.className = "session-results-team";
        teamDiv.classList.add("session-results-cell");

        const logoDiv = teamId !== -1
            ? buildDriverLogoDiv(teamId, {
                isF1: true,
                wrapperClass: "drivers-table-logo-div session-results-driver-logo-div"
            })
            : (() => {
                const empty = document.createElement("div");
                empty.className = "drivers-table-logo-div session-results-driver-logo-div";
                return empty;
            })();
        teamDiv.appendChild(logoDiv);

        const teamNameSpan = document.createElement("span");
        teamNameSpan.className = "session-results-team-name";
        teamNameSpan.textContent = (teamId !== -1) ? formatTeamNameForDisplay((combined_dict?.[teamId] ?? ""), { upper: true }) : "";
        teamDiv.appendChild(teamNameSpan);

        const engineNameSpan = document.createElement("span");
        engineNameSpan.className = "session-results-engine-name";
        if (currentFormula === 1 && teamId !== -1) {
            const engineId = engine_allocations?.[teamId];
            const engineName = engineId != null ? engine_names?.[engineId] : "";
            engineNameSpan.textContent = String(engineName || "").toUpperCase();
        }
        teamDiv.appendChild(engineNameSpan);

        sessionResultRow.appendChild(teamDiv);

        const spacerDiv = document.createElement("div");
        spacerDiv.className = "session-results-spacer";
        sessionResultRow.appendChild(spacerDiv);

        const q1Div = document.createElement("div");
        q1Div.className = "session-results-quali-lap session-results-q1";
        q1Div.classList.add("session-results-cell");
        const q1 = Number(row?.q1FastestLap);
        q1Div.innerText = q1 > 0 ? formatLapTime(q1) : "-";
        if (q1Best != null && q1 > 0 && Math.abs(q1 - q1Best) < 1e-6) q1Div.classList.add("fastest");
        if (!isQualiSession) q1Div.classList.add("hidden");
        sessionResultRow.appendChild(q1Div);

        const q2Div = document.createElement("div");
        q2Div.className = "session-results-quali-lap session-results-q2";
        q2Div.classList.add("session-results-cell");
        const q2 = Number(row?.q2FastestLap);
        q2Div.innerText = q2 > 0 ? formatLapTime(q2) : "-";
        if (q2Best != null && q2 > 0 && Math.abs(q2 - q2Best) < 1e-6) q2Div.classList.add("fastest");
        if (!isQualiSession) q2Div.classList.add("hidden");
        sessionResultRow.appendChild(q2Div);


        //for q3, display difference (without any 0 in front, so if 0:01.223 should be 1.223) to q3best instead of lap time, if q3best is available and the lap time is valid
        const q3Div = document.createElement("div");
        q3Div.className = "session-results-quali-lap session-results-q3";
        q3Div.classList.add("session-results-cell");
        const q3 = Number(row?.q3FastestLap);
        if (q3Best != null && q3 > 0 && Math.abs(q3 - q3Best) < 1e-6) q3Div.classList.add("fastest");
        if (q3Best != null && q3 > 0) {
            const q3Gap = q3 - q3Best;
            q3Div.innerText = q3Gap > 0 ? `+${q3Gap.toFixed(3)}` : formatLapTime(q3);
        }        else {
            q3Div.innerText = q3 > 0 ? formatLapTime(q3) : "-";
        }
        if (!isQualiSession) q3Div.classList.add("hidden");
        sessionResultRow.appendChild(q3Div);

        const lapsDiv = document.createElement("div");
        lapsDiv.className = "session-results-laps";
        lapsDiv.classList.add("session-results-cell");
        const laps = Number(row?.laps);
        lapsDiv.innerText = laps >= 0 ? String(laps) : "-";
        if (!isPracticeSession) lapsDiv.classList.add("hidden");
        sessionResultRow.appendChild(lapsDiv);

        const fastestLapDiv = document.createElement("div");
        fastestLapDiv.className = "session-results-fastest-lap";
        fastestLapDiv.classList.add("session-results-cell");
        if (isPracticeSession) fastestLapDiv.classList.add("session-results-fastest-lap-practice");
        const fl = Number(row?.fastestLap);
        if (fl > 0) {
            if (isPracticeSession && fastestLapBest != null) {
                const flGap = fl - fastestLapBest;
                fastestLapDiv.innerText = flGap > 0 ? `+${flGap.toFixed(3)}` : formatLapTime(fl);
            } else {
                fastestLapDiv.innerText = formatLapTime(fl);
            }
            if (fastestLapBest != null && Math.abs(fl - fastestLapBest) < 1e-6) {
                fastestLapDiv.classList.add("fastest");
            }
        }
        if (isQualiSession) fastestLapDiv.classList.add("hidden");
        sessionResultRow.appendChild(fastestLapDiv);

        const timeDiv = document.createElement("div");
        timeDiv.className = "session-results-time";
        timeDiv.classList.add("session-results-cell");
        if (isEditRace) {
            const dnf = Number(row?.dnf) === 1;
            const rowTime = Number(row?.time);
            const input = document.createElement("input");
            input.className = "session-results-time-input";
            input.type = "text";
            input.value = dnf ? "DNF" : ((rowTime > 0) ? formatLapTime(rowTime) : "");
            input.placeholder = "DNF or 0:00.000";
            input.addEventListener("input", () => {
                const v = String(input.value || "").trim();
                const isDnf = /^dnf$/i.test(v);
                sessionResultRow.dataset.dnf = isDnf ? "1" : "0";
                updateRaceEditPoints();
            });
            timeDiv.appendChild(input);
        }
        else if (isRaceSession) {
            const dnf = Number(row?.dnf) === 1;
            const rowPos = Number(row?.pos);
            const rowTime = Number(row?.time);
            const rowLaps = Number(row?.laps);

            if (dnf) {
                timeDiv.innerText = "DNF";
            }
            else if (rowLaps < leaderLaps) {
                timeDiv.innerText = `+${leaderLaps - rowLaps}L`;
            }
            else if (rowPos === 1 && rowTime > 0) {
                timeDiv.innerText = formatLapTime(rowTime);
            }
            else if (leaderTime > 0 && rowTime > 0) {
                const gap = rowTime - leaderTime;
                timeDiv.innerText = gap > 0 ? `+${gap.toFixed(3)}` : "-";
            }
            else {
                timeDiv.innerText = "-";
            }
        }
        else {
            const rowTime = Number(row?.time);
            timeDiv.innerText = rowTime > 0 ? formatLapTime(rowTime) : "-";
        }
        if (!hasTime) timeDiv.classList.add("hidden");
        if (isQualiSession) timeDiv.classList.add("hidden");
        sessionResultRow.appendChild(timeDiv);

        const qualiGridDiv = document.createElement("div");
        qualiGridDiv.className = "session-results-grid-position";
        qualiGridDiv.classList.add("session-results-cell");
        const qualiGridPosition = getSessionResultsQualiGridPosition(row);
        const gridPenalty = Number(row?.gridPenalty);
        qualiGridDiv.textContent = qualiGridPosition > 0 ? `P${qualiGridPosition}` : "-";
        if (gridPenalty > 0) qualiGridDiv.classList.add("penalty");
        if (!isQualiSession || !hasQualiGrid) qualiGridDiv.classList.add("hidden");
        sessionResultRow.appendChild(qualiGridDiv);

        const pointsDiv = document.createElement("div");
        pointsDiv.className = "session-results-points";
        pointsDiv.classList.add("session-results-cell");
        const pts = Number(row?.points);
        if (pts > 0) {
            pointsDiv.textContent = `+${pts}`;
            pointsDiv.classList.add("positive");
        }
        else {
            pointsDiv.textContent = String(pts);
        }
        sessionResultRow.appendChild(pointsDiv);
        if (!showPointsColumn) pointsDiv.classList.add("hidden");
        if (isEditRace) pointsDiv.dataset.static = "0";

        const container = document.querySelector(".session-results-table .session-results-rows");
        if (container) container.appendChild(sessionResultRow);
    });
    
    const rowsContainer = document.querySelector(".session-results-table .session-results-rows");
    if (rowsContainer && !rowsContainer.dataset.sessionResultsDnDInit) {
        rowsContainer.dataset.sessionResultsDnDInit = "1";
        rowsContainer.addEventListener(IS_DESKTOP ? "pointermove" : "dragover", (e) => {
            if (!sessionResultsEditMode) return;
            if (!sessionResultsDraggedRow) return;
            e.preventDefault();
            sessionResultsDragY = e.clientY;
            if (sessionResultsDragRaf) return;
            sessionResultsDragRaf = requestAnimationFrame(() => {
                sessionResultsDragRaf = 0;
                if (!sessionResultsDraggedRow) return;
                const afterEl = getDragAfterSessionResultsRow(rowsContainer, sessionResultsDragY);
                if (afterEl == null) {
                    if (sessionResultsDraggedRow.nextSibling) rowsContainer.appendChild(sessionResultsDraggedRow);
                }
                else if (afterEl !== sessionResultsDraggedRow) {
                    if (afterEl.previousSibling !== sessionResultsDraggedRow) {
                        rowsContainer.insertBefore(sessionResultsDraggedRow, afterEl);
                    }
                }
            });
        });
    }
    if (isEditRace && rowsContainer) {
        reindexRaceEditPositions(rowsContainer);
        const meta = sessionResultsLastFetched?.meta || {};
        const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
        if (sessionKeyLower === "race") {
            loadSessionResultsPointsInfo().finally(() => updateRaceEditPoints());
        }
        updateRaceEditPoints();
        manageSaveButton(true, "custom", saveSessionResultsRaceEdits);
    }

    const footer = document.querySelector(".session-results-footer");
    if (!footer) return;
    footer.innerHTML = "";
    footer.classList.add("d-none");

    const trackId = Number(meta?.trackId);
    const trackCode = races_names?.[trackId];
    const trackName = trackCode ? countries_data?.[String(trackCode)]?.track : "";

    let fastestTime = null;
    let fastestRow = null;

    if (isQualiSession) {
        results.forEach((r) => {
            const times = [Number(r?.q1FastestLap), Number(r?.q2FastestLap), Number(r?.q3FastestLap)]
                .filter((v) => v > 0);
            const best = times.length ? Math.min(...times) : null;
            if (best != null && (fastestTime == null || best < fastestTime)) {
                fastestTime = best;
                fastestRow = r;
            }
        });
    }
    else if (fastestLapBest != null) {
        fastestTime = fastestLapBest;
        fastestRow = results.find((r) => {
            const fl = Number(r?.fastestLap);
            return fl > 0 && Math.abs(fl - fastestLapBest) < 1e-6;
        }) || null;
    }

    if (!fastestRow || fastestTime == null) return;

    const labelDiv = document.createElement("div");
    labelDiv.className = "session-results-footer-label";
    labelDiv.textContent = "Fastest Lap";
    footer.appendChild(labelDiv);

    const footerDriverDiv = document.createElement("div");
    footerDriverDiv.className = "session-results-driver-name";
    const footerDriverName = String(fastestRow?.name ?? "");
    const footerNameParts = footerDriverName.split(" ");
    const footerNameSpan = document.createElement("span");
    footerNameSpan.className = "session-results-first-name";
    const footerSurnameSpan = document.createElement("span");
    footerSurnameSpan.className = "bold-font session-results-surname";
    format_name(footerDriverName, footerNameParts, footerNameSpan, footerSurnameSpan);
    footerSurnameSpan.textContent = String(footerSurnameSpan.textContent || "").toUpperCase();
    footerDriverDiv.appendChild(footerNameSpan);
    footerDriverDiv.appendChild(footerSurnameSpan);
    footer.appendChild(footerDriverDiv);

    const footerTeamDiv = document.createElement("div");
    footerTeamDiv.className = "session-results-team";
    const footerTeamId = Number(fastestRow?.teamId ?? -1);
    const footerLogoDiv = footerTeamId !== -1
        ? buildDriverLogoDiv(footerTeamId, {
            isF1: true,
            wrapperClass: "drivers-table-logo-div session-results-driver-logo-div"
        })
        : (() => {
            const empty = document.createElement("div");
            empty.className = "drivers-table-logo-div session-results-driver-logo-div";
            return empty;
        })();
    footerTeamDiv.appendChild(footerLogoDiv);

    const footerTeamNameSpan = document.createElement("span");
    footerTeamNameSpan.className = "session-results-team-name";
    footerTeamNameSpan.textContent = (footerTeamId !== -1) ? formatTeamNameForDisplay((combined_dict?.[footerTeamId] ?? ""), { upper: true }) : "";
    footerTeamDiv.appendChild(footerTeamNameSpan);

    const footerEngineNameSpan = document.createElement("span");
    footerEngineNameSpan.className = "session-results-engine-name";
    if (currentFormula === 1 && footerTeamId !== -1) {
        const engineId = engine_allocations?.[footerTeamId];
        const engineName = engineId != null ? engine_names?.[engineId] : "";
        footerEngineNameSpan.textContent = String(engineName || "").toUpperCase();
    }
    footerTeamDiv.appendChild(footerEngineNameSpan);
    footer.appendChild(footerTeamDiv);

    const rightDiv = document.createElement("div");
    rightDiv.className = "session-results-footer-right";

    const timeDiv = document.createElement("div");
    timeDiv.className = "session-results-footer-time";
    timeDiv.textContent = formatLapTime(fastestTime);
    footer.appendChild(timeDiv);

    const trackDiv = document.createElement("div");
    trackDiv.className = "session-results-footer-track";
    trackDiv.textContent = String(trackName || "");
    trackDiv.classList.toggle("d-none", !trackName);
    rightDiv.appendChild(trackDiv);

    footer.appendChild(rightDiv);

    footer.classList.remove("d-none");
}

function getDragAfterSessionResultsRow(container, y) {
    const rows = [...container.querySelectorAll(".session-results-row:not(.dragging)")];
    return rows.reduce((closest, child) => {
        const box = child.getBoundingClientRect();
        const offset = y - box.top - box.height / 2;
        if (offset < 0 && offset > closest.offset) {
            return { offset, element: child };
        }
        return closest;
    }, { offset: Number.NEGATIVE_INFINITY, element: null }).element;
}

function reindexRaceEditPositions(container) {
    const rows = Array.from(container.querySelectorAll(".session-results-row"));
    rows.forEach((rowEl, i) => {
        const posDiv = rowEl.querySelector(".session-results-position");
        if (!posDiv) return;
        const pos = i + 1;
        posDiv.textContent = String(pos);
        posDiv.classList.toggle("champion", pos === 1);
        posDiv.classList.toggle("second", pos === 2);
        posDiv.classList.toggle("third", pos === 3);
        rowEl.classList.toggle("leader", pos === 1);
    });
}

function parseSessionResultsTimeToSeconds(txt) {
    const s = String(txt || "").trim();
    if (!s || s === "-") return null;
    if (/^dnf$/i.test(s)) return null;
    const parts = s.split(":").map(p => p.trim());
    if (parts.length === 3) {
        const h = Number(parts[0]);
        const m = Number(parts[1]);
        const sec = Number(parts[2]);
        return h * 3600 + m * 60 + sec;
    }
    if (parts.length === 2) {
        const m = Number(parts[0]);
        const sec = Number(parts[1]);
        return m * 60 + sec;
    }
    const sec = Number(parts[0]);
    return sec;
}

async function saveSessionResultsRaceEdits() {
    if (!sessionResultsEditMode || !sessionResultsLastFetched) return;
    const meta = sessionResultsLastFetched?.meta || {};
    const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    const raceId = Number(sessionResultsLastFetched?.raceId ?? meta?.raceId);
    const year = String(sessionResultsLastFetched?.year ?? "").trim();

    const original = Array.isArray(sessionResultsLastFetched?.results) ? sessionResultsLastFetched.results : [];
    const timeByDriver = new Map(original.map(r => [String(r?.driverId), Number(r?.time)]));
    const dnfByDriver = new Map(original.map(r => [String(r?.driverId), Number(r?.dnf) === 1 ? 1 : 0]));

    const container = document.querySelector(".session-results-table .session-results-rows");
    if (!container) return;
    const rows = Array.from(container.querySelectorAll(".session-results-row"));
    const edits = [];

    for (let i = 0; i < rows.length; i++) {
        const rowEl = rows[i];
        const driverId = Number(rowEl.dataset.driverid);

        const input = rowEl.querySelector(".session-results-time-input");
        const txt = input ? input.value : "";
        const isDnf = /^dnf$/i.test(String(txt || "").trim());
        let dnf = isDnf ? 1 : 0;

        let time = isDnf ? 0 : parseSessionResultsTimeToSeconds(txt);
        if (time == null && !isDnf) {
            const orig = timeByDriver.get(String(driverId));
            time = orig;
            dnf = dnfByDriver.get(String(driverId)) ?? 0;
        }

        edits.push({ driverId, finishingPos: i + 1, time, dnf });
    }

    try {
        const isSprint = sessionKeyLower === "sprintrace";
        const payload = { raceId, edits, isSprint, sessionKey: sessionKeyLower };
        const originalDotd = Number(meta?.dotdDriverId);
        if (sessionKeyLower === "race" && Number(sessionResultsEditDotdId) > 0 && Number(sessionResultsEditDotdId) !== originalDotd) {
            payload.dotdDriverId = Number(sessionResultsEditDotdId);
        }
        const resp = await new Command("editRaceResults", payload).promiseExecute();
        await updateFront(resp);
        sessionResultsEditMode = false;
        manageSaveButton(false);
        new Command("sessionResultsRequest", { year, gameYear: game_version, raceId, sessionKey: sessionKeyLower }).execute();
    } catch (e) {
        new_update_notifications("Failed to save race results", "error");
        console.error(e);
    }
}

async function loadSessionResultsPointsInfo() {
    if (sessionResultsPointsInfo) return sessionResultsPointsInfo;
    if (sessionResultsPointsInfoPromise) return sessionResultsPointsInfoPromise;
    sessionResultsPointsInfoPromise = new Command("pointsRegulationsRequest", {}).promiseExecute()
        .then((resp) => {
            sessionResultsPointsInfo = resp?.content ?? null;
            return sessionResultsPointsInfo;
        })
        .catch((e) => {
            console.error(e);
            return null;
        })
        .finally(() => {
            sessionResultsPointsInfoPromise = null;
        });
    return sessionResultsPointsInfoPromise;
}

function updateRaceEditPoints() {
    if (!sessionResultsEditMode || !sessionResultsLastFetched) return;
    const meta = sessionResultsLastFetched?.meta || {};
    const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    if (sessionKeyLower !== "race" && sessionKeyLower !== "sprintrace") return;

    const container = document.querySelector(".session-results-table .session-results-rows");
    if (!container) return;

    let posToPts = new Map();
    let doublePoints = false;
    let flBonusEnabled = false;

    const original = Array.isArray(sessionResultsLastFetched?.results) ? sessionResultsLastFetched.results : [];
    const flByDriver = new Map(original.map(r => [Number(r?.driverId), Number(r?.fastestLap)]));

    if (sessionKeyLower === "race") {
        const pointsInfo = sessionResultsPointsInfo;
        if (!pointsInfo || !Array.isArray(pointsInfo.positionAndPoints)) return;

        const raceId = Number(sessionResultsLastFetched?.raceId ?? meta?.raceId);
        const yearKey = String(sessionResultsLastFetched?.year ?? "").trim();
        const events = sessionResultsEventsCache.get(yearKey);
        const lastRaceId = Array.isArray(events) && events.length
            ? Math.max(...events.map(e => Number(e?.[0])))
            : null;

        doublePoints = Number(pointsInfo?.isLastraceDouble) === 1 && lastRaceId != null && Number(raceId) === Number(lastRaceId);
        flBonusEnabled = Number(pointsInfo?.fastestLapBonusPoint) === 1;

        posToPts = new Map(pointsInfo.positionAndPoints
            .map(r => [Number(r?.[0]), Number(r?.[1])])
        );
    } else {
        // Sprint: keep the same points distribution as the original sprint results (pos -> points)
        original.forEach((r) => {
            const pos = Number(r?.pos);
            const pts = Number(r?.points);
            const dnf = Number(r?.dnf) === 1;
            if (!dnf && pos > 0 && pos !== 99) posToPts.set(pos, Math.max(0, pts));
        });
    }

    let fastestDriverId = null;
    let fastestLap = null;
    for (const [driverId, fl] of flByDriver.entries()) {
        if (fl > 0 && (fastestLap == null || fl < fastestLap)) {
            fastestLap = fl;
            fastestDriverId = driverId;
        }
    }

    const rows = Array.from(container.querySelectorAll(".session-results-row"));
    rows.forEach((rowEl, idx) => {
        const pos = idx + 1;
        const driverId = Number(rowEl.dataset.driverid);
        const dnf = Number(rowEl.dataset.dnf) === 1;
        let pts = 0;
        if (!dnf) {
            pts = Number(posToPts.get(pos) ?? 0);
            if (sessionKeyLower === "race" && flBonusEnabled && fastestDriverId != null && driverId === fastestDriverId && pos <= 10 && pts > 0) {
                pts += 1;
            }
            if (doublePoints) pts *= 2;
        }

        const pointsDiv = rowEl.querySelector(".session-results-points");
        if (!pointsDiv) return;
        pointsDiv.classList.remove("positive");
        pointsDiv.textContent = String(pts);
        if (pts > 0) {
            pointsDiv.textContent = `+${pts}`;
            pointsDiv.classList.add("positive");
        }
    });
}

function setupSessionResultsEditToggle() {
    const btn = document.getElementById("sessionResultsEditToggle");
    if (!btn || btn.dataset.init) return;
    btn.dataset.init = "1";
    btn.addEventListener("click", () => {
        if (!sessionResultsLastFetched) return;
        const meta = sessionResultsLastFetched?.meta || {};
        const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
        if (sessionKeyLower !== "race" && sessionKeyLower !== "sprintrace") return;
        sessionResultsEditMode = !sessionResultsEditMode;
        if (!sessionResultsEditMode) {
            manageSaveButton(false);
        } else {
            const currentDotd = Number(meta?.dotdDriverId);
            sessionResultsEditDotdId = currentDotd > 0 ? currentDotd : null;
        }
        onSessionResultsFetched(sessionResultsLastFetched);
    });
}

function setupSessionResultsCompactToggle() {
    const btn = document.getElementById("sessionResultsCompactToggle");
    if (!btn || btn.dataset.init) return;
    btn.dataset.init = "1";
    btn.addEventListener("click", () => {
        sessionResultsCompactMode = !sessionResultsCompactMode;
        btn.querySelector("span").textContent = sessionResultsCompactMode ? "Expand" : "Compact";
        btn.querySelector("i").className = sessionResultsCompactMode ? "bi bi-arrows-expand-vertical" : "bi bi-arrows-collapse-vertical";
        const table = document.querySelector(".session-results-table");
        if (table) table.classList.toggle("is-compact", sessionResultsCompactMode);
    });
}

function setupSessionResultsSessionStepButton() {
    const btn = document.getElementById("sessionResultsSessionStepButton");
    if (!btn || btn.dataset.init) return;
    btn.dataset.init = "1";
    btn.addEventListener("click", () => {
        const nextSessionKey = String(btn.dataset.nextSessionKey || "").toLowerCase();
        const year = String(btn.dataset.year || "").trim();
        const raceId = Number(btn.dataset.raceId);
        if (!nextSessionKey || !year || raceId <= 0) return;
        openSessionResultsForRace(year, raceId, nextSessionKey);
    });
}

function safeJsonDownload(filename, jsonObj) {
    try {
        const content = JSON.stringify(jsonObj, null, 2);
        const blob = new Blob([content], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
    } catch (e) {
        console.error(e);
        if (typeof new_update_notifications === "function") {
            new_update_notifications("Failed to export JSON", "error");
        }
    }
}

function slugifyForFilename(txt) {
    const s = String(txt || "").trim().toLowerCase();
    return s
        .replace(/grand prix/gi, "gp")
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "")
        .slice(0, 80) || "unknown";
}

function slugifyForUniqueName(txt) {
    const s = String(txt || "").trim().toLowerCase();
    return s.replace(/[^a-z0-9]+/g, "").slice(0, 40) || "unknown";
}

function normalizeRltoolsDriverName(name) {
    return String(name || "").replace(/\bAndreaKimi\b/g, "Kimi").trim();
}

function getRltoolsTrackUniqueName(trackId, year) {
    const trackCode = races_names?.[Number(trackId)];
    const rlToolsName = trackCode ? String(countries_data?.[String(trackCode)]?.rlToolsName || "").trim() : "";
    if (rlToolsName) return rlToolsName;
    const trackName = getGpDisplayName(trackId);
    return `${slugifyForUniqueName(trackName)}.${year || "0"}`;
}

function getQualifyingStageNumber(qualifyingStage) {
    return Number(qualifyingStage?.fileSuffix) || 0;
}

function getSessionPositionForExport(sessionKeyLower, weekendType, qualifyingStage = null) {
    const isSprintWeekend = Number(weekendType) === 1;
    const qualiStageNumber = getQualifyingStageNumber(qualifyingStage);

    if (sessionKeyLower === "fp" || sessionKeyLower === "fp1" || sessionKeyLower === "fp2" || sessionKeyLower === "fp3") {
        return 0;
    }

    if (sessionKeyLower === "sprintquali") {
        return qualiStageNumber || 0;
    }

    if (sessionKeyLower === "sprintrace") {
        return 4;
    }

    if (sessionKeyLower === "quali") {
        if (isSprintWeekend) {
            return qualiStageNumber > 0 ? qualiStageNumber + 3 : 4;
        }
        return qualiStageNumber || 0;
    }

    if (sessionKeyLower === "race") {
        return isSprintWeekend ? 7 : 4;
    }

    return 0;
}

function getRltoolsSessionType(sessionKeyLower) {
    if (sessionKeyLower === "race" || sessionKeyLower === "sprintrace") return "Race";
    if (sessionKeyLower === "quali" || sessionKeyLower === "sprintquali") return "Qualification";
    if (sessionKeyLower === "fp" || sessionKeyLower === "fp1" || sessionKeyLower === "fp2" || sessionKeyLower === "fp3") return "Practice";
    return "Unknown";
}

function getRltoolsSessionFilenamePart(sessionKeyLower) {
    if (sessionKeyLower === "quali") return "qualification";
    if (sessionKeyLower === "sprintquali") return "sprint_qualification";
    if (sessionKeyLower === "fp" || sessionKeyLower === "fp1") return "practice_1";
    if (sessionKeyLower === "fp2") return "practice_2";
    if (sessionKeyLower === "fp3") return "practice_3";
    if (sessionKeyLower === "sprintrace") return "sprint_race";
    if (sessionKeyLower === "race") return "race";
    return slugifyForFilename(sessionKeyLower);
}

function getRltoolsQualifyingStageConfigs() {
    return [
        { lapKey: "q1FastestLap", qualType: "Q1", fileSuffix: "1" },
        { lapKey: "q2FastestLap", qualType: "Q2", fileSuffix: "2" },
        { lapKey: "q3FastestLap", qualType: "Q3", fileSuffix: "3" }
    ];
}

function secondsToIntMs(v) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(n * 1000);
}

function getShownSessionResultsRowsForExport() {
    if (!sessionResultsLastFetched) return [];
    const meta = sessionResultsLastFetched?.meta || {};
    const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    const original = Array.isArray(sessionResultsLastFetched?.results) ? sessionResultsLastFetched.results : [];

    if (!sessionResultsEditMode || (sessionKeyLower !== "race" && sessionKeyLower !== "sprintrace")) {
        return original.map(r => ({ ...r }));
    }

    const container = document.querySelector(".session-results-table .session-results-rows");
    if (!container) return original.map(r => ({ ...r }));

    const byDriverId = new Map(original.map(r => [Number(r?.driverId), r]));
    const timeByDriver = new Map(original.map(r => [String(r?.driverId), Number(r?.time)]));
    const dnfByDriver = new Map(original.map(r => [String(r?.driverId), Number(r?.dnf) === 1 ? 1 : 0]));

    const rows = Array.from(container.querySelectorAll(".session-results-row"));
    const merged = [];

    for (let i = 0; i < rows.length; i++) {
        const rowEl = rows[i];
        const driverId = Number(rowEl.dataset.driverid);
        const base = byDriverId.get(driverId) || { driverId };

        const input = rowEl.querySelector(".session-results-time-input");
        const txt = input ? input.value : "";
        const isDnf = /^dnf$/i.test(String(txt || "").trim());
        let dnf = isDnf ? 1 : 0;
        let time = isDnf ? 0 : parseSessionResultsTimeToSeconds(txt);
        if (time == null && !isDnf) {
            const orig = timeByDriver.get(String(driverId));
            time = orig;
            dnf = dnfByDriver.get(String(driverId)) ?? 0;
        }

        merged.push({
            ...base,
            pos: i + 1,
            time,
            dnf
        });
    }

    return merged;
}

function buildRltoolsExportObject(options = {}) {
    if (!sessionResultsLastFetched) return null;
    const meta = sessionResultsLastFetched?.meta || {};
    const year = String(sessionResultsLastFetched?.year ?? "").trim();
    const trackId = Number(meta?.trackId);
    const weekendType = Number(meta?.weekendType);
    const trackName = getGpDisplayName(trackId);

    const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    const sessionType = getRltoolsSessionType(sessionKeyLower);
    const qualifyingStage = sessionType === "Qualification" ? options.qualifyingStage || null : null;
    const sessionPosition = getSessionPositionForExport(sessionKeyLower, weekendType, qualifyingStage);
    const stageLapKey = qualifyingStage?.lapKey || "";

    const raceType = "Regular";
    const qualType = qualifyingStage?.qualType || "Regular";

    const rows = getShownSessionResultsRowsForExport();
    const allResults = Array.isArray(rows) ? rows : [];
    const results = qualifyingStage
        ? allResults
            .filter((r) => Number(r?.[stageLapKey]) > 0)
            .sort((a, b) => {
                const aLap = Number(a?.[stageLapKey]) || 0;
                const bLap = Number(b?.[stageLapKey]) || 0;
                if (aLap !== bLap) return aLap - bLap;
                return (Number(a?.pos) || 0) - (Number(b?.pos) || 0);
            })
        : allResults;

    if (!results.length) return null;

    const stagePositions = new Map();
    if (qualifyingStage) {
        results
            .forEach((r, idx) => {
                stagePositions.set(Number(r?.driverId), idx + 1);
            });
    }

    const bestLapByRow = (r) => {
        if (sessionType === "Race") return Number(r?.fastestLap) || 0;
        if (qualifyingStage) return Number(r?.[stageLapKey]) || 0;
        if (sessionType === "Qualification") {
            const times = [Number(r?.q1FastestLap), Number(r?.q2FastestLap), Number(r?.q3FastestLap)].filter(v => v > 0);
            return times.length ? Math.min(...times) : 0;
        }
        return Number(r?.fastestLap) || Number(r?.time) || 0;
    };

    const leaderRow = results[0] || null;
    const leaderTimeSec = (() => {
        if (!leaderRow) return 0;
        if (sessionType === "Race") return Number(leaderRow?.time) || 0;
        if (sessionType === "Qualification") return bestLapByRow(leaderRow);
        return Number(leaderRow?.time) || Number(leaderRow?.fastestLap) || 0;
    })();
    const leaderTimeInt = secondsToIntMs(leaderTimeSec);

    let fastestLapTimeSec = 0;
    let fastestLapDriverName = "";
    for (const r of results) {
        const t = bestLapByRow(r);
        if (t > 0 && (fastestLapTimeSec <= 0 || t < fastestLapTimeSec)) {
            fastestLapTimeSec = t;
            fastestLapDriverName = normalizeRltoolsDriverName(r?.name);
        }
    }

    const dotdDriverId = Number(meta?.dotdDriverId);
    const dotdName = (sessionKeyLower === "race" && dotdDriverId > 0)
        ? normalizeRltoolsDriverName(results.find(r => Number(r?.driverId) === dotdDriverId)?.name)
        : "";

    const drivers = results.map((r) => {
        const driverName = normalizeRltoolsDriverName(r?.name);
        const teamId = Number(r?.teamId ?? -1);
        const teamName = (teamId !== -1) ? String(combined_dict?.[teamId] ?? "") : "";
        const teamUnique = teamName ? `${slugifyForUniqueName(teamName)}.${year || "0"}` : "";
        const lapsCount = Number(r?.laps) || 0;
        const bestLapTimeInt = secondsToIntMs(bestLapByRow(r));

        let timeSec = 0;
        if (sessionType === "Race") timeSec = Number(r?.time) || 0;
        else if (sessionType === "Qualification") timeSec = 0;
        else timeSec = Number(r?.time) || Number(r?.fastestLap) || 0;

        const timeInt = secondsToIntMs(timeSec);
        const gapInt = sessionType === "Race" && leaderTimeInt > 0 && timeInt > 0 && Number(r?.pos) !== 1
            ? Math.max(0, timeInt - leaderTimeInt)
            : 0;
        const status = sessionType === "Race"
            ? ((timeInt > 0 && Number(r?.dnf) !== 1) ? "Ok" : "Dnf")
            : ((bestLapTimeInt > 0 || lapsCount > 0) ? "Ok" : "Dns");

        const base = {
            Driver: { Name: driverName },
            RaceNumber: Number(r?.raceNumber) || 0,
            Position: qualifyingStage ? (stagePositions.get(Number(r?.driverId)) || 0) : (Number(r?.pos) || 0),
            Team: { Name: teamName, UniqueName: teamUnique },
            SeatType: "Primary",
            Status: status,
            TimeInt: timeInt,
            GapInt: gapInt
        };

        if (sessionType === "Race") {
            base.FastestLapTimeInt = secondsToIntMs(Number(r?.fastestLap) || 0);
            base.LapsCount = lapsCount;
            base.GridPosition = Number(r?.grid) || 0;
        } else {
            base.TimeInt = 0;
            base.GapInt = 0;
            base.FastestLapTimeInt = bestLapTimeInt;
            base.LapsCount = lapsCount;
        }

        return base;
    });

    const out = {
        SessionType: sessionType,
        RaceType: raceType,
        QualType: qualType,
        SessionPosition: sessionPosition,
        Date: null,
        TrackName: trackName,
        TrackUniqueName: getRltoolsTrackUniqueName(trackId, year),
        Drivers: drivers
    };

    if (fastestLapTimeSec > 0 && fastestLapDriverName) {
        out.FastestLapDriver = { Name: fastestLapDriverName };
        out.FastestLapTimeInt = secondsToIntMs(fastestLapTimeSec);
    }

    if (dotdName) {
        out.DriverDayDriver = { Name: dotdName };
    }

    return out;
}

function exportShownSessionResultsToRltools() {
    if (!sessionResultsLastFetched) {
        if (typeof new_update_notifications === "function") {
            new_update_notifications("No session results to export", "error");
        }
        return;
    }

    const meta = sessionResultsLastFetched?.meta || {};
    const year = String(sessionResultsLastFetched?.year ?? "").trim() || "unknown_year";
    const trackName = getGpDisplayName(meta?.trackId);
    const sessionKeyLower = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase() || "unknown_session";
    const sessionSlug = getRltoolsSessionFilenamePart(sessionKeyLower);
    const exports = [];

    if (sessionKeyLower === "quali" || sessionKeyLower === "sprintquali") {
        getRltoolsQualifyingStageConfigs().forEach((stage) => {
            const payload = buildRltoolsExportObject({ qualifyingStage: stage });
            if (!payload) return;
            exports.push({
                filename: `results_${slugifyForFilename(trackName)}_${slugifyForFilename(year)}_${slugifyForFilename(sessionSlug)}${stage.fileSuffix}.json`,
                payload
            });
        });
    } else {
        const payload = buildRltoolsExportObject();
        if (!payload) return;
        exports.push({
            filename: `results_${slugifyForFilename(trackName)}_${slugifyForFilename(year)}_${slugifyForFilename(sessionSlug)}.json`,
            payload
        });
    }

    if (!exports.length) return;

    exports.forEach(({ filename, payload }) => {
        safeJsonDownload(filename, payload);
    });

    if (typeof new_update_notifications === "function") {
        if (exports.length === 1) {
            new_update_notifications(`Exported ${exports[0].filename}`, "success");
        } else {
            new_update_notifications(`Exported ${exports.length} files`, "success");
        }
    }
}

function setupSessionResultsExportRltoolsButton() {
    const compactToggle = document.getElementById("sessionResultsCompactToggle");
    if (!compactToggle) return;

    const existing = document.getElementById("sessionResultsExportRltoolsButton");
    if (existing) return;

    const btn = document.createElement("div");
    btn.className = "button-with-icon d-none";
    btn.id = "sessionResultsExportRltoolsButton";
    
    const icon = document.createElement("i");
    icon.className = "bi bi-box-arrow-up";
    btn.appendChild(icon);

    const span = document.createElement("span");
    span.textContent = "RLtools";
    btn.appendChild(span);

    btn.addEventListener("click", exportShownSessionResultsToRltools);

    compactToggle.parentNode.insertBefore(btn, compactToggle);
}

setupSessionResultsEditToggle();
setupSessionResultsCompactToggle();
setupSessionResultsExportRltoolsButton();
setupSessionResultsSessionStepButton();

//time comes in seconds.miliseconds, and I want it in hh:mm:ss.sss format (if no hh, then mm:ss.sss)
function formatLapTime(lapTimeMs) {
    const totalMs = Math.floor(lapTimeMs * 1000);
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const milliseconds = totalMs % 1000;
    //if it starts by a 0, remove it
    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
    }
    else {
        return `${minutes}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
    }
    
}

function formatGapTime(lapTimeMs) {
    const totalMs = Math.floor(lapTimeMs * 1000);
    const hours = Math.floor(totalMs / 3600000);
    const minutes = Math.floor((totalMs % 3600000) / 60000);
    const seconds = Math.floor((totalMs % 60000) / 1000);
    const milliseconds = totalMs % 1000;

    if (hours > 0) {
        return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
    }

    if (minutes > 0) {
        return `${minutes}:${String(seconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
    }

    return `${seconds}.${String(milliseconds).padStart(3, "0")}`;
}

function getGpDisplayName(trackId) {
    const key = races_names?.[Number(trackId)];
    return names_full?.[key] || key || `Track ${trackId}`;
}

function getSessionOptionsForWeekend(weekendType) {
    const isSprint = Number(weekendType) === 1;
    if (isSprint) {
        return [
            { key: "fp", label: "Free Practice", shortLabel: "FP" },
            { key: "sprintquali", label: "Sprint Quali", shortLabel: "Sprint Q" },
            { key: "sprintrace", label: "Sprint Race", shortLabel: "Sprint R" },
            { key: "quali", label: "Qualifying", shortLabel: "Qualifying" },
            { key: "race", label: "Race", shortLabel: "Race" }
        ];
    }
    return [
        { key: "fp1", label: "Free Practice 1", shortLabel: "FP1" },
        { key: "fp2", label: "Free Practice 2", shortLabel: "FP2" },
        { key: "fp3", label: "Free Practice 3", shortLabel: "FP3" },
        { key: "quali", label: "Qualifying", shortLabel: "Qualifying" },
        { key: "race", label: "Race", shortLabel: "Race" }
    ];
}

function getSessionOptionByKey(weekendType, sessionKey) {
    const key = String(sessionKey || "").toLowerCase();
    return getSessionOptionsForWeekend(weekendType).find((option) => option.key === key) || null;
}

function getEventAvailableSessionKeys(eventRow, weekendType) {
    const keys = eventRow[8]
        .map((key) => String(key || "").toLowerCase())
        .filter(Boolean);
    if (keys.length) return keys;

    const completedSessionsCount = Number(eventRow?.[7]);
    if (completedSessionsCount > 0) {
        return getSessionOptionsForWeekend(weekendType)
            .slice(0, completedSessionsCount)
            .map((option) => option.key);
    }

    return [];
}

function buildSessionResultsGpMeta(year, eventRow) {
    const raceId = Number(eventRow[0]);
    const trackId = Number(eventRow[1]);
    const weekendType = Number(eventRow[2]);
    const availableSessionKeys = getEventAvailableSessionKeys(eventRow, weekendType);
    const latestSessionKey = String(eventRow[6] || availableSessionKeys[availableSessionKeys.length - 1] || "").toLowerCase();

    return {
        year: String(year),
        raceId,
        trackId,
        weekendType,
        latestSessionKey,
        availableSessionKeys
    };
}

function getCachedSessionResultsGpMeta(year, raceId) {
    const events = sessionResultsEventsCache.get(String(year)) || [];
    const eventRow = events.find((event) => Number(event[0]) === Number(raceId));
    return eventRow ? buildSessionResultsGpMeta(year, eventRow) : null;
}

function getCurrentSeasonYear() {
    const yearItems = Array.from(document.querySelectorAll("#yearMenu a"));
    const currentYearItem = yearItems.find((item) => item.dataset.year !== "all");
    return currentYearItem ? String(currentYearItem.dataset.year) : "";
}

function isCurrentSeasonYear(year) {
    return String(year).trim() === getCurrentSeasonYear();
}

function shouldShowSessionResultsSessionStepButton(typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value) {
    const selectedYear = document.getElementById("yearButton")?.dataset?.year || sessionResultsLastFetched?.year;
    return typeVal === "sessionresults" && sessionResultsLastFetched && isCurrentSeasonYear(selectedYear);
}

async function getSessionResultsEventsForYear(year) {
    const yearKey = String(year).trim();
    let events = sessionResultsEventsCache.get(yearKey);
    if (events) return events;

    const resp = await new Command("eventsFromRequest", { year: yearKey, formula: 1 }).promiseExecute();
    events = resp?.content?.events || [];
    sessionResultsEventsCache.set(yearKey, events);
    return events;
}

function getMatchingSessionResultsGpMeta(year, trackId) {
    const events = sessionResultsEventsCache.get(String(year)) || [];
    const eventRow = events.find((event) => Number(event[1]) === Number(trackId));
    return eventRow ? buildSessionResultsGpMeta(year, eventRow) : null;
}

function getSessionResultsTargetSessionKey(gpMeta, preferredSessionKey) {
    const sessionKey = String(preferredSessionKey || "").toLowerCase();
    if (gpMeta.availableSessionKeys.includes(sessionKey)) {
        return sessionKey;
    }
    return gpMeta.latestSessionKey || gpMeta.availableSessionKeys[gpMeta.availableSessionKeys.length - 1] || "";
}

function clearSessionResultsSelection() {
    sessionResultsYearSelectionToken += 1;
    sessionResultsLastFetched = null;
    sessionResultsActiveGpAnchor = null;
    sessionResultsActiveGpMeta = null;
    sessionResultsEditMode = false;
    manageSaveButton(false);

    const recordsButton = document.getElementById("recordsTypeButton");
    if (recordsButton) {
        const label = recordsButton.querySelector("span.dropdown-label");
        if (label) label.textContent = "Session Results";
        recordsButton.dataset.value = "sessionresults";
    }

    const sessionResultsTable = document.querySelector(".session-results-table");
    if (sessionResultsTable) sessionResultsTable.classList.add("d-none");

    updateTopPanelControlsVisibility();
}

async function syncSessionResultsForYear(selectedYear) {
    if (!sessionResultsLastFetched) return;

    const token = ++sessionResultsYearSelectionToken;
    const meta = sessionResultsLastFetched.meta || {};
    const trackId = Number(meta.trackId);
    const preferredSessionKey = String(sessionResultsLastFetched.sessionKey || meta.sessionKey || "").toLowerCase();

    await getSessionResultsEventsForYear(selectedYear);
    if (token !== sessionResultsYearSelectionToken) return;

    const gpMeta = getMatchingSessionResultsGpMeta(selectedYear, trackId);
    if (!gpMeta) {
        clearSessionResultsSelection();
        return;
    }

    const sessionKey = getSessionResultsTargetSessionKey(gpMeta, preferredSessionKey);
    if (!sessionKey) {
        clearSessionResultsSelection();
        return;
    }

    openSessionResultsForRace(selectedYear, gpMeta.raceId, sessionKey);
}

function syncSessionResultsSessionStepButton() {
    const btn = document.getElementById("sessionResultsSessionStepButton");
    if (!btn) return;

    const typeVal = document.querySelector("#recordsTypeButton")?.dataset?.value;
    const showButton = shouldShowSessionResultsSessionStepButton(typeVal);
    btn.classList.toggle("d-none", !showButton);
    if (!showButton) return;

    const meta = sessionResultsLastFetched?.meta || {};
    const year = String(sessionResultsLastFetched?.year ?? "").trim();
    const raceId = Number(sessionResultsLastFetched?.raceId ?? meta?.raceId);
    const weekendType = Number(meta?.weekendType);
    const sessionKey = String(sessionResultsLastFetched?.sessionKey ?? meta?.sessionKey ?? "").toLowerCase();
    const sessionOption = getSessionOptionByKey(weekendType, sessionKey);
    const cachedGpMeta = getCachedSessionResultsGpMeta(year, raceId);
    const availableSessionKeys = cachedGpMeta?.availableSessionKeys?.length
        ? cachedGpMeta.availableSessionKeys
        : getSessionOptionsForWeekend(weekendType).map((option) => option.key);
    const currentIndex = availableSessionKeys.indexOf(sessionKey);
    const nextSessionKey = currentIndex >= 0 && availableSessionKeys.length
        ? availableSessionKeys[(currentIndex + 1) % availableSessionKeys.length]
        : "";

    btn.querySelector("span").textContent = sessionOption?.shortLabel || sessionOption?.label || sessionKey;
    btn.dataset.year = year;
    btn.dataset.raceId = String(raceId);
    btn.dataset.nextSessionKey = nextSessionKey || "";
    btn.classList.toggle("is-disabled", !nextSessionKey || availableSessionKeys.length <= 1);
}

function openSessionResultsForRace(year, raceId, sessionKey) {
    const recordsButton = document.getElementById("recordsTypeButton");
    const gpMeta = getCachedSessionResultsGpMeta(year, raceId);
    if (recordsButton) {
        recordsButton.querySelector("span.dropdown-label").textContent = gpMeta ? getGpDisplayName(gpMeta.trackId) : "Session Results";
        recordsButton.dataset.value = "sessionresults";
    }
    if (gpMeta) {
        sessionResultsActiveGpMeta = gpMeta;
    }
    syncRecordsTypeDropdownChecks();
    updateTopPanelControlsVisibility();
    showSessionResultsTable();
    new Command("sessionResultsRequest", { year, gameYear: game_version, raceId, sessionKey }).execute();
}

async function populateSessionResultsMenu() {
    const gpMenu = document.getElementById("sessionResultsGpMenu");
    if (!gpMenu) return;

    const gpList = document.getElementById("sessionResultsGpList");
    const sessionMenu = document.getElementById("sessionResultsSessionMenu");
    if (!gpList || !sessionMenu) return;

    const yearBtn = document.getElementById("yearButton");
    const selectedYear = yearBtn?.dataset?.year;
    if (!selectedYear || selectedYear === "all") {
        gpList.innerHTML = "";
        sessionMenu.classList.remove("is-open");
        sessionMenu.innerHTML = "";
        sessionResultsActiveGpAnchor = null;
        sessionResultsActiveGpMeta = null;

        const item = document.createElement("a");
        item.className = "redesigned-dropdown-item";
        item.textContent = "Select a Year";
        gpList.appendChild(item);
        return;
    }

    gpList.innerHTML = "";
    sessionMenu.classList.remove("is-open");
    sessionMenu.innerHTML = "";
    sessionResultsActiveGpAnchor = null;
    sessionResultsActiveGpMeta = null;

    const loading = document.createElement("a");
    loading.className = "redesigned-dropdown-item";
    loading.textContent = "Loading...";
    gpList.appendChild(loading);

    try {
        let events = sessionResultsEventsCache.get(selectedYear);
        if (!events) {
            const resp = await new Command("eventsFromRequest", { year: selectedYear, formula: 1 }).promiseExecute();
            events = resp?.content?.events || [];
            sessionResultsEventsCache.set(selectedYear, events);
        }

        gpList.innerHTML = "";
        const doneEvents = events.filter((eventRow) =>
            getEventAvailableSessionKeys(eventRow, Number(eventRow?.[2])).length > 0
        );

        doneEvents.forEach((evt) => {
            const gpMeta = buildSessionResultsGpMeta(selectedYear, evt);
            const { raceId, trackId, latestSessionKey } = gpMeta;

            const trigger = document.createElement("a");
            trigger.className = "redesigned-dropdown-item";
            trigger.style.cursor = "pointer";

            const label = document.createElement("span");
            label.textContent = getGpDisplayName(trackId);
            const chevron = document.createElement("i");
            chevron.className = "bi bi-chevron-right";
            trigger.appendChild(label);
            trigger.appendChild(chevron);

            trigger.addEventListener("mouseenter", () => {
                sessionResultsActiveGpAnchor = trigger;
                sessionResultsActiveGpMeta = gpMeta;
                populateAndShowSessionResultsSessionMenu();
            });

            trigger.addEventListener("click", () => {
                sessionResultsActiveGpAnchor = trigger;
                sessionResultsActiveGpMeta = gpMeta;
                openSessionResultsForRace(selectedYear, raceId, latestSessionKey || "race");
            });

            gpList.appendChild(trigger);
        });

        if (doneEvents.length === 0) {
            const item = document.createElement("a");
            item.className = "redesigned-dropdown-item";
            item.textContent = "No completed sessions";
            gpList.appendChild(item);
        }

        if (!gpMenu.dataset.sessionResultsSessionMenuInit) {
            gpMenu.dataset.sessionResultsSessionMenuInit = "1";

            const reposition = () => populateAndShowSessionResultsSessionMenu({ repositionOnly: true });
            document.getElementById("sessionResultsGpList")?.addEventListener("scroll", reposition);

            gpMenu.addEventListener("mouseleave", () => {
                sessionMenu.classList.remove("is-open");
                sessionResultsActiveGpAnchor = null;
                sessionResultsActiveGpMeta = null;
            });
        }
    } catch (e) {
        gpList.innerHTML = "";
        const item = document.createElement("a");
        item.className = "redesigned-dropdown-item";
        item.textContent = "Failed to load events";
        gpList.appendChild(item);
        console.error(e);
    }
}

function populateAndShowSessionResultsSessionMenu(opts = {}) {
    const sessionMenu = document.getElementById("sessionResultsSessionMenu");
    const gpMenu = document.getElementById("sessionResultsGpMenu");
    const gpList = document.getElementById("sessionResultsGpList");
    if (!sessionMenu || !gpMenu || !gpList) return;

    if (!sessionResultsActiveGpAnchor || !sessionResultsActiveGpMeta) {
        sessionMenu.classList.remove("is-open");
        return;
    }

    const { year, raceId, weekendType, availableSessionKeys = [] } = sessionResultsActiveGpMeta;

    if (!opts.repositionOnly) {
        sessionMenu.innerHTML = "";
        const options = getSessionOptionsForWeekend(weekendType)
            .filter((option) => availableSessionKeys.includes(option.key));

        options.forEach((opt) => {
            const a = document.createElement("a");
            a.className = "redesigned-dropdown-item";
            a.style.cursor = "pointer";
            a.textContent = opt.label;
            a.addEventListener("click", () => {
                openSessionResultsForRace(year, raceId, opt.key);
            });
            sessionMenu.appendChild(a);
        });

        if (!options.length) {
            sessionMenu.classList.remove("is-open");
            return;
        }
    }

    // Position the session menu aligned with the hovered GP row (inside the scroll container)
    const top = sessionResultsActiveGpAnchor.offsetTop - gpList.scrollTop;
    sessionMenu.style.top = `${Math.max(0, top)}px`;
    sessionMenu.classList.add("is-open");
}

function setYearButton(el) {
    const yearBtn = document.getElementById("yearButton");
    yearBtn.querySelector("span.dropdown-label").textContent = el.textContent.trim();
    yearBtn.dataset.year = el.dataset.year;           // <- guardamos el valor
    syncYearDropdownChecks()
}

export function loadRecordsList(data) {
    const recordsList = document.querySelector(".records-list")
    recordsList.innerHTML = ""
    let visibleIndex = 0;
    const hideHistoric = document.querySelector(".hide-historic-drivers").classList.contains("active");

    data.forEach(function (record, index) {
        if (record.value <= 0) return;
        let recordDiv = document.createElement("div")
        recordDiv.classList = "record-item"

        if (record.teamId !== -1) {
            recordDiv.classList.add(`${team_dict[record.teamId]}-record`)
        }
        else {
            recordDiv.classList.add("generic-record")
        }

        const isHistoric = record.id === -1;
        if (isHistoric) recordDiv.classList.add("historic-driver");

        const shouldHide = isHistoric && hideHistoric;
        if (shouldHide) recordDiv.classList.add("d-none");

        const number = document.createElement("div");
        number.className = "record-number";
        if (!shouldHide) {
            number.textContent = `${++visibleIndex}.`;
        } else {
            number.textContent = "";
        }

        let recordName = document.createElement("div")
        recordName.classList = "record-name"
        let fullName = news_insert_space(record.name)
        let surname = fullName.split(" ").pop()
        let nameSpan = document.createElement("span")
        nameSpan.textContent = fullName.replace(surname, "")
        let surnameSpan = document.createElement("span")
        surnameSpan.textContent = surname
        surnameSpan.classList = "bold-font record-surname"

        recordName.appendChild(nameSpan)
        recordName.appendChild(surnameSpan)

        let numberAndName = document.createElement("div")
        numberAndName.classList = "number-and-name"

        let nameAndTeam = document.createElement("div")
        nameAndTeam.classList = "name-and-team"

        let teamDiv = document.createElement("div")
        teamDiv.classList = "record-team"
        teamDiv.textContent = record.teamId !== -1 ? formatTeamNameForDisplay(combined_dict[record.teamId]) : record.retired === 1 ? "Retired" : "N/A";

        nameAndTeam.appendChild(recordName)
        nameAndTeam.appendChild(teamDiv)

        numberAndName.appendChild(number)

        const recordTeamId = Number(record.teamId ?? -1);
        if (recordTeamId !== -1) {
            const logoDiv = buildDriverLogoDiv(recordTeamId, {
                isF1: currentFormula === 1,
                wrapperClass: "drivers-table-logo-div record-logo-div"
            });
            numberAndName.appendChild(logoDiv);
        }

        numberAndName.appendChild(nameAndTeam)

        let extraStatsSection = document.createElement("div")
        extraStatsSection.classList = "extra-stats-section"

        let totalStarts = document.createElement("div")
        totalStarts.classList = "extra-stat"
        totalStarts.textContent = `Races: ${record.totalStarts}`

        let percentageRate = document.createElement("div")
        percentageRate.classList = "extra-stat perecentage-rate"
        if (record.record === "wins" || record.record === "champs") {
            percentageRate.textContent = `Win Rate: ${(record.totalWins / record.totalStarts * 100).toFixed(2)}%`
        }
        else if (record.record === "podiums") {
            percentageRate.textContent = `Podium Rate: ${(record.totalPodiums / record.totalStarts * 100).toFixed(2)}%`
        }
        else if (record.record === "poles") {
            percentageRate.textContent = `Pole Rate: ${(record.totalPoles / record.totalStarts * 100).toFixed(2)}%`
        }
        else if (record.record === "fastestlaps") {
            percentageRate.textContent = `Fastest Lap Rate: ${(record.totalFastestLaps / record.totalStarts * 100).toFixed(2)}%`
        }
        if (record.record !== "races" && record.record !== "points" && record.record !== "dotd") {
            extraStatsSection.appendChild(percentageRate)
        }

        let firstRace = document.createElement("div")
        firstRace.classList = "extra-stat"
        let trackName = record.firstRace.trackName ? record.firstRace.trackName : (record.firstRace.trackId ? getGpDisplayName(record.firstRace.trackId) : "")
        firstRace.textContent = `First Race: ${trackName} ${record.firstRace.season}`

        let firstPodium = document.createElement("div")
        firstPodium.classList = "extra-stat"
        let podiumTrackName = record.firstPodium.trackName ? record.firstPodium.trackName : (record.firstPodium.trackId ? getGpDisplayName(record.firstPodium.trackId) : "")
        firstPodium.textContent = `First Podium: ${podiumTrackName} ${record.firstPodium.season}`

        let firstWin = document.createElement("div")
        firstWin.classList = "extra-stat"
        let winTrackName = record.firstWin.trackName ? record.firstWin.trackName : (record.firstWin.trackId ? getGpDisplayName(record.firstWin.trackId) : "")
        firstWin.textContent = `First Win: ${winTrackName} ${record.firstWin.season}`

        let lastWin = document.createElement("div")
        lastWin.classList = "extra-stat"
        let lastWinTrackName = record.lastWin.trackName ? record.lastWin.trackName : (record.lastWin.trackId ? getGpDisplayName(record.lastWin.trackId) : "")
        lastWin.textContent = `Last Win: ${lastWinTrackName} ${record.lastWin.season}`

        let fastestLaps = document.createElement("div")
        fastestLaps.classList = "extra-stat"
        fastestLaps.textContent = `Fastest Laps: ${record.totalFastestLaps}`

        let sprintWins = document.createElement("div")
        sprintWins.classList = "extra-stat"
        sprintWins.textContent = `Sprint Wins: ${record.totalSprintWins}`

        let poles = document.createElement("div")
        poles.classList = "extra-stat"
        poles.textContent = `Poles: ${record.totalPoles}`

        let podiums = document.createElement("div")
        podiums.classList = "extra-stat"
        podiums.textContent = `Podiums: ${record.totalPodiums}`

        let points = document.createElement("div")
        points.classList = "extra-stat"
        points.textContent = `Points: ${record.totalPointsScored}`

        let wins = document.createElement("div")
        wins.classList = "extra-stat"
        wins.textContent = `Wins: ${record.totalWins}`

        let champs = document.createElement("div")
        champs.classList = "extra-stat"
        champs.textContent = `WDCs: ${record.totalChampionshipWins}`

        if (document.querySelector("#yearButton").dataset.year === "all" && record.record !== "races") {
            extraStatsSection.appendChild(totalStarts)
        }
        if (record.record !== "points") {
            extraStatsSection.appendChild(points)
        }

        if (record.firstRace.season !== 0) {
            extraStatsSection.appendChild(firstRace)
        }
        if (record.firstPodium.season !== 0) {
            extraStatsSection.appendChild(firstPodium)
        }
        if (record.firstWin.season !== 0) {
            extraStatsSection.appendChild(firstWin)
        }
        if (record.lastWin.season !== 0) {
            extraStatsSection.appendChild(lastWin)
        }

        if (record.record !== "fastestlaps" && record.totalFastestLaps > 0) {
            extraStatsSection.appendChild(fastestLaps)
        }

        if (record.totalSprintWins > 0) {
            extraStatsSection.appendChild(sprintWins)
        }

        if (record.record !== "wins" && record.totalWins > 0) {
            extraStatsSection.appendChild(wins)
        }
        if (record.record !== "podiums" && record.totalPodiums > 0) {
            extraStatsSection.appendChild(podiums)
        }
        if (record.record !== "poles" && record.totalPoles > 0) {
            extraStatsSection.appendChild(poles)
        }
        if (record.record !== "champs" && record.totalChampionshipWins > 0) {
            extraStatsSection.appendChild(champs)
        }

        let totalPoints = document.createElement("div")
        totalPoints.classList = "extra-stat"
        totalPoints.textContent = `Points: ${record.totalPointsScored}`

        numberAndName.appendChild(extraStatsSection)

        let recordValue = document.createElement("div")
        recordValue.classList = "record-value"
        recordValue.textContent = record.value


        recordDiv.appendChild(numberAndName)
        recordDiv.appendChild(recordValue)
        recordsList.appendChild(recordDiv)
    });
}

export function loadTeamRecordsList(payload) {
    const recordsList = document.querySelector(".records-list");
    recordsList.innerHTML = "";

    const data = Array.isArray(payload) ? payload : payload?.record;
    if (!Array.isArray(data) || data.length === 0) return;

    let visibleIndex = 0;

    const formatNameNoUppercase = (fullName, spanName, spanLastName) => {
        if (!fullName) return;
        if (fullName.length > 17) {
            let nameArray = fullName.split(" ");
            let firstName = nameArray[0];
            if (insert_space(firstName).includes(" ")) {
                let splitName = insert_space(firstName).split(" ");
                spanName.textContent = splitName[0][0] + ". " + splitName[1] + " ";
            } else {
                spanName.textContent = firstName[0] + ". ";
            }

            spanLastName.textContent = nameArray.slice(1).join(" ");
        } else {
            const nameSplitted = fullName.split(" ");
            spanName.textContent = insert_space(nameSplitted[0]) + " ";
            spanLastName.textContent = nameSplitted.slice(1).join(" ");
        }
    };

    const buildTeamDriverInline = (driver) => {
        const wrap = document.createElement("span");
        wrap.className = "record-team-driver";

        const num = driver?.number;
        if (num != null) {
            const numSpan = document.createElement("span");
            numSpan.className = "record-driver-number";
            numSpan.textContent = `#${num}`;
            wrap.appendChild(numSpan);
        }

        const name = String(driver?.name ?? "").trim();
        if (name) {
            const parts = name.split(" ");
            const nameSpan = document.createElement("span");
            const lastSpan = document.createElement("span");
            formatNameNoUppercase(name, nameSpan, lastSpan);
            wrap.appendChild(nameSpan);
            wrap.appendChild(lastSpan);
        }

        return wrap;
    };

    data.forEach((item) => {
        const teamId = Number(item?.teamId ?? item?.TeamID ?? -1);
        const value = Number(item?.value ?? 0);
        if (teamId === -1) return;
        if (value <= 0) return;

        const recordDiv = document.createElement("div");
        recordDiv.classList = "record-item";

        if (team_dict[teamId]) {
            recordDiv.classList.add(`${team_dict[teamId]}-record`);
        }
        else {
            recordDiv.classList.add("generic-record");
        }

        const numberAndName = document.createElement("div");
        numberAndName.classList = "number-and-name";

        const number = document.createElement("div");
        number.className = "record-number";
        number.textContent = `${++visibleIndex}.`;

        const logoDiv = buildDriverLogoDiv(teamId, {
            isF1: true,
            wrapperClass: "drivers-table-logo-div record-logo-div"
        });

        const nameAndTeam = document.createElement("div");
        nameAndTeam.classList = "name-and-team";

        const recordName = document.createElement("div");
        recordName.classList = "record-name bold-font";
        recordName.textContent = formatTeamNameForDisplay(combined_dict[teamId] || "", { upper: true });

        nameAndTeam.appendChild(recordName);

        const driversObj = item?.drivers;
        const driver1 = driversObj?.driver1 ?? null;
        const driver2 = driversObj?.driver2 ?? null;
        if (driver1 || driver2) {
            const driversDiv = document.createElement("div");
            driversDiv.classList = "record-team record-team-drivers";

            const drivers = [driver1, driver2].filter(Boolean);
            drivers.forEach((driver, idx) => {
                if (idx > 0) {
                    const sep = document.createElement("span");
                    sep.className = "record-drivers-separator";
                    sep.textContent = "|";
                    driversDiv.appendChild(sep);
                }
                driversDiv.appendChild(buildTeamDriverInline(driver));
            });

            nameAndTeam.appendChild(driversDiv);
        }

        numberAndName.appendChild(number);
        numberAndName.appendChild(logoDiv);
        numberAndName.appendChild(nameAndTeam);

        const breakdown = Array.isArray(item?.breakdown) ? item.breakdown : [];
        if (breakdown.length > 0) {
            const extraStatsSection = document.createElement("div");
            extraStatsSection.classList = "extra-stats-section";

            breakdown.forEach((d) => {
                if (!d || Number(d.count) <= 0) return;
                const statDiv = document.createElement("div");
                statDiv.classList = "extra-stat";

                const driverName = String(d.name ?? "").trim();
                if (driverName) {
                    const parts = driverName.split(" ");
                    const nameSpan = document.createElement("span");
                    const lastSpan = document.createElement("span");
                    formatNameNoUppercase(driverName, nameSpan, lastSpan);
                    statDiv.appendChild(nameSpan);
                    statDiv.appendChild(lastSpan);
                }

                const countSpan = document.createElement("span");
                countSpan.textContent = `: ${d.count}`;
                statDiv.appendChild(countSpan);

                extraStatsSection.appendChild(statDiv);
            });

            numberAndName.appendChild(extraStatsSection);
        }

        const recordValue = document.createElement("div");
        recordValue.classList = "record-value";
        recordValue.textContent = String(value);

        recordDiv.appendChild(numberAndName);
        recordDiv.appendChild(recordValue);
        recordsList.appendChild(recordDiv);
    });
}

document.querySelectorAll("#recordsTypeDropdown > a").forEach(function (elem) {   
    elem.addEventListener("click", function () {
        document.querySelector("#recordsTypeButton span").textContent = elem.textContent
        document.querySelector("#recordsTypeButton").dataset.value = elem.dataset.value
        syncRecordsTypeDropdownChecks()
        updateTopPanelControlsVisibility();
        manageRecordsSelected(null)
    })
})

document.querySelector("#recordsTypeDropdown .session-results-root")?.addEventListener("mouseenter", () => {
    populateSessionResultsMenu();
});

document.querySelector("#recordsTypeDropdown .session-results-root")?.addEventListener("click", () => {
    const recordsButton = document.getElementById("recordsTypeButton");
    if (recordsButton) {
        recordsButton.querySelector("span.dropdown-label").textContent = "Session Results";
        recordsButton.dataset.value = "sessionresults";
    }
    syncRecordsTypeDropdownChecks();
    updateTopPanelControlsVisibility();
    manageRecordsSelected(null);
});

document.querySelector(".hide-historic-drivers").addEventListener("click", function () {
    this.classList.toggle("active");
    this.querySelector("span").textContent = this.classList.contains("active") ? "Show Historic Drivers" : "Hide Historic Drivers"

    const recordsList = document.querySelectorAll(".record-item");

    // Ocultar/mostrar históricos
    recordsList.forEach(function (record) {
        if (record.classList.contains("historic-driver")) {
            record.classList.toggle("d-none");
        }
    });

    // Renumerar solo los visibles
    let visibleIndex = 1;
    recordsList.forEach(function (record) {
        if (!record.classList.contains("d-none")) {
            const numberEl = record.querySelector(".record-number");
            if (numberEl) {
                numberEl.textContent = `${visibleIndex}.`;
            }
            visibleIndex++;
        }
    });
});
