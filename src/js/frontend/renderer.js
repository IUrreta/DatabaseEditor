import { marked } from 'marked';
import DOMPurify from 'dompurify';

import { resetTeamEditing, fillLevels, longTermObj, originalCostCap, gather_team_data, gather_pit_crew, teamCod } from './teams';
import {
    resetViewer, generateYearsMenu, resetYearButtons, update_logo, setEngineAllocations, engine_names, new_drivers_table, new_teams_table,
    new_load_drivers_table, new_load_teams_table, addEngineName, deleteEngineName, reloadTables,
    populateSeasonReview,
    onSessionResultsFetched, refreshRecordsAfterDataChange
} from './seasonViewer';
import { loadSaveTracks, combined_dict, abreviations_dict, codes_dict, logos_disc, mentality_to_global_menatality, difficultyConfig, default_dict, weightDifConfig, defaultDifficultiesConfig, defaultTurningPointsFrequencyPreset, turningPointsFrequencyLabels, themeToolbarLogos } from './config';
import {
    freeDriversDiv, insert_space, place_staff, remove_drivers, add_marquees_transfers, place_drivers, sortList, update_name,
    manage_modal,
    initFreeDriversElems
} from './transfers';
import { load_calendar, updatePreviousSeasonCalendarIcon } from './calendar';
import { renderJuniorGrid, resetJuniorView } from './juniorGrid';
import './connectionStatus';
  import {
      load_performance, load_performance_graph, load_attributes, manage_engineStats, load_cars, load_custom_engines,
      order_by, load_car_attributes, viewingGraph, load_parts_stats, load_parts_list, update_max_design, teamsEngine, load_one_part,
      teamSelected, gather_engines_data, gather_custom_engines_data, reload_performance_graph, load_team_expertise, load_team_next_season_car, gather_team_expertise_data, performanceDetailsMode, setPerformanceCurrentSeason, load_engine_conditions, gather_engine_condition_data,
      updateEngineLabels
  } from './performance';
import {
    removeStatsDrivers, place_drivers_editStats, place_staff_editStats, typeOverall, setStatPanelShown, setTypeOverall,
    typeEdit, setTypeEdit, change_elegibles, getName, calculateOverall, listenersStaffGroups,
    initStatsDrivers, loadNumbers, loadRandomStaffDraft, isDraftProfileSelected, applyDraftForenameUpdate, applyCountryLocaleUpdate,
    getDraftCreateData, applyDraftBasicDataCreated, applyDraftRandomAttributes, selectPendingCreatedStaff
} from './stats';
import {
    resetH2H, hideComp, colors_dict, load_drivers_h2h, sprintsListeners, racePaceListener, qualiPaceListener, manage_h2h_bars, load_labels_initialize_graphs,
    reload_h2h_graphs, init_colors_dict, edit_colors_dict, setMidGrid, setMaxRaces, setRelativeGrid
} from './head2head';
import { place_news, updateNewsYearsButton } from './news.js';
import { load_regulations, gather_regulations_data } from './regulations.js';
import { loadRecordsList, loadTeamRecordsList } from './seasonViewer';
import { updateEditsWithModData } from '../backend/scriptUtils/modUtils.js';
import { dbWorker, handleDragEnter, handleDragLeave, handleDragOver, handleDrop, processSaveFile } from './dragFile';
import { Command } from "../backend/command.js";
import { saveAs } from "file-saver";
import members from "../../data/members.json"
import { createTeamReplacers, logos_configs, pretty_names } from "./teamReplacements.js";

import bootstrap from "bootstrap/dist/js/bootstrap.bundle.min.js";
import { getRecentHandles, saveHandleToRecents, removeRecentHandle } from './recentsManager.js';
import { initSeasonMods, syncAduoTpToggles, syncMods2025Dependencies, updateMod2025Blocking } from './seasonMods.js';
import { inverted_countries_abreviations } from '../backend/scriptUtils/countries.js';
import { getFlagUrl } from "./flags.js";
import { isDesktop, deliverExportedSave, markSaveDirty, markSaveClean, openExternal } from "../platform/index.js";
import { apiFetch, apiOrigin, setAuthToken } from "../platform/api.js";



const driverTransferPill = document.getElementById("transferpill");       
const editStatsPill = document.getElementById("statspill");
const CalendarPill = document.getElementById("calendarpill");
const regulationsPill = document.getElementById("regulationspill");
const carPill = document.getElementById("carpill");
const viewPill = document.getElementById("viewerpill");
const h2hPill = document.getElementById("h2hpill");
const constructorsPill = document.getElementById("constructorspill")      
const newsPill = document.getElementById("newspill")
const modPill = document.getElementById("modpill")

export const editorPill = document.getElementById("editorPill")
export const gamePill = document.getElementById("gamePill")
const patreonPill = document.getElementById("patreonPill")

const driverTransferDiv = document.getElementById("driver_transfers");
const editStatsDiv = document.getElementById("edit_stats");
const customCalendarDiv = document.getElementById("custom_calendar");
const regulationsDiv = document.getElementById("regulations");
const carPerformanceDiv = document.getElementById("car_performance");
const viewDiv = document.getElementById("season_viewer");
const h2hDiv = document.getElementById("head2head_viewer");
const teamsDiv = document.getElementById("edit_teams");
const seasonModsDiv = document.getElementById("season_mods")
const newsDiv = document.getElementById("news")

const patchNotesBody = document.getElementById("patchNotesBody")
const selectImageButton = document.getElementById('selectImage');
const patreonLoginButton = document.getElementById('patreonLoginButton');
const patreonLogoutButton = document.getElementById('patreonLogoutButton');
const patreonToolLoginButton = document.getElementById('patreonToolLoginButton');
const userToolButton = document.getElementById('userToolButton');
const saveFileButton = document.getElementById('saveFileButton');
const panicDownloadButton = document.getElementById("panicDownloadButton");
const downloadSaveIcon = document.querySelector(".bi-file-earmark-arrow-down");
const recordsSeasonExportMenu = document.getElementById("recordsSeasonExportMenu");
const recordsSeasonExportButton = document.getElementById("recordsSeasonExportButton");
const migrateResultsButton = document.getElementById("migrateResultsButton");
const migrateResultsMenu = document.getElementById("migrateResultsMenu");
const exportRecordsSeasonsButton = document.getElementById("exportRecordsSeasonsButton");
const importRecordsSeasonsButton = document.getElementById("importRecordsSeasonsButton");
const importRecordsSeasonsInput = document.getElementById("importRecordsSeasonsInput");

let recordsExportSelectedSeasons = new Set();

const scriptsArray = [newsDiv, h2hDiv, viewDiv, driverTransferDiv, editStatsDiv, teamsDiv, customCalendarDiv, regulationsDiv, carPerformanceDiv, seasonModsDiv]
initSeasonMods();

const dropDownMenu = document.getElementById("dropdownMenu");

const notificationPanel = document.getElementById("notificationPanel");

const patreonLogo = document.querySelector(".footer .bi-custom-patreon");
const patreonSlideUp = document.querySelector(".patreon-slide-up");
const slideUpClose = document.getElementById("patreonSlideUpClose")
const patreonUnlockables = document.querySelector(".patreon-unlockables")       
const downloadSaveButton = document.querySelector(".download-save-button")      
const downloadSaveProgress = document.getElementById("downloadSaveProgress");
const downloadSaveProgressFill = document.getElementById("downloadSaveProgressFill");

const patreonThemes = document.querySelector(".patreon-themes");

const status = document.querySelector(".status-info")
const updateInfo = document.querySelector(".update-info")

const turningPointsFrequencyConfig = document.getElementById("turningPointsFrequencyConfig");
const turningPointsFrequencySlider = document.getElementById("turningPointsFrequencySlider");
const turningPointsFrequencyLabel = document.getElementById("turningPointsFrequencyLabel");
const forceEditorMinimapColorsToggle = document.getElementById("forceEditorMinimapColorsToggle");

function updateTurningPointsFrequencyUI() {
    if (!turningPointsFrequencySlider || !turningPointsFrequencyLabel) return;
    const idx = parseInt(turningPointsFrequencySlider.value, 10);
    turningPointsFrequencySlider.value = String(idx);
    turningPointsFrequencyLabel.textContent = turningPointsFrequencyLabels[idx];
    const directionClass =
        idx === defaultTurningPointsFrequencyPreset
            ? "tp-default"
            : idx > defaultTurningPointsFrequencyPreset
                ? "tp-more"
                : "tp-less";
    turningPointsFrequencyLabel.className = `option-state ${directionClass}`;
}

const fileInput = document.getElementById('fileInput');
const saveFileInput = document.getElementById('saveFileInput');
const noNotifications = ["Custom Engines fetched", "Cars fetched", "Part values fetched", "Parts stats fetched", "Team expertise fetched", "Team next season expertise fetched", "Expertise updated", "Next season expertise updated", "24 Year", "Game Year", "Performance fetched", "Season performance fetched", "Config", "ERROR", "Montecarlo fetched", "TeamData Fetched", "Progress", "JIC", "Calendar fetched", "Contract fetched", "Staff Fetched", "Engines fetched", "Results fetched", "Year fetched", "Numbers fetched", "H2H fetched", "DriversH2H fetched", "H2HDriver fetched", "Retirement fetched", "Prediction Fetched", "Events to Predict Fetched", "Events to Predict Modal Fetched", "Junior grid fetched"]
const glowSpot = document.querySelector('.glow-spot');
const blockDiv = document.getElementById('blockDiv');

let difficulty_dict = {
    "-2": "Custom",
    0: "default",
    1: "reduced weight",
    2: "extra-hard",
    3: "brutal",
    4: "unfair",
    5: "insane",
    6: "impossible"
}

let inverted_difficulty_dict = {
    "disabled": -1,
    "default": 0,
    "reduced weight": 1,
    "extra-hard": 2,
    "brutal": 3,
    "unfair": 4,
    "insane": 5,
    "impossible": 6
}
let difcultyCustom = "default"

export let game_version = 2023;
export let custom_team = false;
export let nightlyBlock = false;
let latestSaveYear = null;
let firstShow = false;
let configCopy;
let selectedPlayerNationality = null;

let managingTeamChanged = false;
let isSaveSelected = 0;
let scriptSelected = 0;
let divBlocking = 1;
let saveName;
let tempImageData = null;
let lastVisibleIndex = 0;
let viewerLoaded = false;

export let selectedTheme = "default-theme";
let isNightlyHost = false;
let hasPatreonThemeAccess = false;

let newsAvailable = {
    "normal": false,
    "turning": false,
}

let versionNow;
const versionPanel = document.querySelector('.version-panel');
const heroVersionText = document.getElementById('heroVersionText');
const parchModalTitle = document.getElementById("patchModalTitle")

let notificationsQueue = [];
let isShowingNotification = false;

const repoOwner = 'IUrreta';
const repoName = 'DatabaseEditor';


export function setSaveName(name) {
    saveName = name;
}

export function getSaveName() {
    return saveName;
}

export function setIsShowingNotification(value) {
    isShowingNotification = value;
}



/**
 * get the patch notes from the actual version fro the github api
 */
async function getPatchNotes() {
    try {
        if (versionNow.slice(-3) !== "dev" && !versionNow.includes("nightly")) {
            let response = await fetch(`https://api.github.com/repos/${repoOwner}/${repoName}/releases/tags/${versionNow}`);
            let data = await response.json();
            let changes = data.body;
            let changesHTML = DOMPurify.sanitize(marked(changes));
            patchNotesBody.innerHTML = changesHTML
            let h1Elements = patchNotesBody.querySelectorAll("h1");

            h1Elements.forEach(function (h1Element) {
                let h4Element = document.createElement("h4");
                h4Element.textContent = h1Element.textContent;
                h4Element.classList.add("bold-font")
                patchNotesBody.replaceChild(h4Element, h1Element);
            });

            let h2Elements = patchNotesBody.querySelectorAll("h2");
            h2Elements.forEach(function (h1Element) {
                let h4Element = document.createElement("h4");
                h4Element.textContent = h1Element.textContent;
                h4Element.classList.add("bold-font")
                patchNotesBody.replaceChild(h4Element, h1Element);
            });
        }
        else if (versionNow.includes("nightly")) {
            let response = await fetch('/data/nightly_patch_notes.md');
            let changes = await response.text();
            let changesHTML = DOMPurify.sanitize(marked(changes));
            patchNotesBody.innerHTML = changesHTML
            let h1Elements = patchNotesBody.querySelectorAll("h1");

            h1Elements.forEach(function (h1Element) {
                let h4Element = document.createElement("h4");
                h4Element.textContent = h1Element.textContent;
                h4Element.classList.add("bold-font")
                patchNotesBody.replaceChild(h4Element, h1Element);
            });

            let h2Elements = patchNotesBody.querySelectorAll("h2");
            h2Elements.forEach(function (h1Element) {
                let h4Element = document.createElement("h4");
                h4Element.textContent = h1Element.textContent;
                h4Element.classList.add("bold-font")
                patchNotesBody.replaceChild(h4Element, h1Element);
            });
        }
    } catch {
        console.log("Couldn't find patch notes")
    }


}

// Patreon OAuth Logic
function startPatreonLogin() {
    if (isDesktop) {
        startDesktopPatreonLogin();
        return;
    }
    window.location.href = '/api/auth/patreon/login';
}

let desktopLoginPoll = null;

/**
 * Desktop app: the login happens in the system browser. The app makes up a one-time `state`,
 * the site stores the session under it once Patreon answers, and the app picks it up here.
 */
function startDesktopPatreonLogin() {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const state = "desktop_" + Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("");
    openExternal(`${apiOrigin()}/api/auth/patreon/login?state=${state}`);
    new_update_notifications("Finish logging in with Patreon in your browser", "success");

    clearInterval(desktopLoginPoll);
    const startedAt = Date.now();
    desktopLoginPoll = setInterval(async () => {
        if (Date.now() - startedAt > 10 * 60 * 1000) {
            clearInterval(desktopLoginPoll);
            return;
        }
        try {
            const res = await apiFetch(`/api/auth/desktop/poll?state=${state}`);
            if (!res.ok) return;
            const data = await res.json();
            if (data.pending || !data.token) return;
            clearInterval(desktopLoginPoll);
            setAuthToken(data.token);
            const tier = await getUserTier();
            updatePatreonUI(tier);
            new_update_notifications(`Welcome ${tier.user?.fullName || ""}! Tier: ${tier.tier}`, "success");
        } catch {
            // offline for a moment: keep trying until the timeout
        }
    }, 2000);
}

if (patreonLoginButton) {
    patreonLoginButton.addEventListener('click', startPatreonLogin);
}

if (patreonToolLoginButton) {
    patreonToolLoginButton.addEventListener('click', startPatreonLogin);
}

if (patreonLogoutButton) {
    patreonLogoutButton.addEventListener('click', () => {
        handleLogout();
    });
}

if (userToolButton) {
    userToolButton.addEventListener('click', () => {
        const userToolMenu = document.querySelector('.userToolMenu');
        if (userToolMenu) {
            userToolMenu.classList.toggle('hidden');
        }
    });
}

if (saveFileButton && saveFileInput) {
    saveFileInput.addEventListener('change', async (event) => {
        const file = event.target.files[0];
        if (file) {
            await processSaveFile(file);
        }
        saveFileInput.value = '';
    });

    saveFileButton.addEventListener('click', async () => {
        const ok = await confirmModal({
            title: "Warning about selecting your save file",
            body: "Selecting your save file this way (in stead of drag and drop) will not save your save in the Recents section. Are you sure you want to continue?",
            confirmText: "Continue",
            cancelText: "Cancel"
        })
        if (ok) {
            saveFileInput.click();
        }
    });
}



async function handleLogout() {
    if (isDesktop) {
        // The desktop session is just the stored token
        setAuthToken(null);
        updatePatreonUI({ isLoggedIn: false, tier: 'Free', tierNumber: 0, whitelisted: false, paidMember: false });
        return;
    }
    try {
        const response = await fetch('/api/auth/patreon/logout');

        if (response.ok) {
            updatePatreonUI({ isLoggedIn: false, tier: 'Free', tierNumber: 0, whitelisted: false, paidMember: false });

            window.location.reload();
        }
    } catch (error) {
        console.error("Logout failed", error);
    }
}

/**
 * Retrieves the user's Patreon tier from the cookie.
 * @returns {Promise<{paidMember: boolean, tier: string, tierNumber?: number, whitelisted: boolean, isLoggedIn: boolean, user: {fullName: string}}>} An object containing the user's tier information.
 */
export async function getUserTier() {
    try {
        const response = await apiFetch('/api/me');
        const data = await response.json();

        // The structure matches what api/me.js returns
        //set a window variable with the user data to be used in other places of the frontend without needing to call the api again
        let windowData = {
            paidMember: data.paidMember,
            tier: data.tier,
            tierNumber: data.tierNumber,
            whitelisted: !!data.whitelisted,
            isLoggedIn: data.isLoggedIn,
        };
        window.__USER_DATA__ = windowData;
        windowData.user = { fullName: data.user?.fullName || '' };
        return windowData;
    } catch (error) {
        console.error("Failed to check auth status", error);
        return { paidMember: false, tier: 'Free', whitelisted: false, isLoggedIn: false };
    }
}

async function validateSession() {
    // The desktop app has no cookie: /api/me tells whether its token is still valid
    if (isDesktop) return true;
    try {
        const res = await fetch("/api/check-cookie");
        const data = await res.json();

        // Only force an OAuth refresh when an existing cookie is detected but invalid/legacy.
        // Not having a cookie simply means "not logged in" and should not redirect.
        if (data.valid === false && data.hasCookie === true) {
            window.location.href = "/api/auth/patreon/login";
            return false;
        }

        return true;

    } catch (err) {
        console.error("Error checking Patreon session:", err);
        return false;
    }
}

// Check for OAuth code
const urlParams = new URLSearchParams(window.location.search);
const code = urlParams.get('code');
const oauthState = urlParams.get('state');

if (code) {
    // Clear the code from URL to prevent re-submission on refresh
    window.history.replaceState({}, document.title, window.location.pathname);

    const stateQuery = oauthState ? `&state=${encodeURIComponent(oauthState)}` : "";
    fetch(`/api/auth/patreon/verify?code=${encodeURIComponent(code)}${stateQuery}`)
        .then(res => res.json())
        .then(data => {
            if (data.success && data.desktop) {
                // Login started from the desktop app: it picks the session up by itself
                new_update_notifications(`Logged in as ${data.user.fullName} in the desktop app. You can close this tab.`, "success");
                getUserTier().then(updatePatreonUI);
            }
            else if (data.success) {
                new_update_notifications(`Welcome ${data.user.fullName}! Tier: ${data.tier}`, "success");

                // Update UI
                updatePatreonUI(data);
                maybeReloadForNightlyAccess(data);
            } else {
                new_update_notifications(`Login failed: ${data.error}`, "error");
                updatePatreonUI(data);
            }
        })
        .catch(err => {
            console.error('Patreon verification error:', err);
            new_update_notifications("Error verifying Patreon status", "error");
        });
} else {
    validateSession().then(() => {
        getUserTier().then(updatePatreonUI);
    });
}

function maybeReloadForNightlyAccess(tierInfo) {
    const isNightly = window.location.hostname.includes("nightly");
    if (!isNightly) return;

    const insiderOrFounder = tierInfo?.tier === "Insider" || tierInfo?.tier === "Founder";
    if (nightlyBlock && tierInfo?.isLoggedIn && insiderOrFounder) {
        setTimeout(() => window.location.reload(), 50);
    }
}

function updatePatreonUI(tier) {
    hasPatreonThemeAccess = !!tier.paidMember;
    init_colors_dict(selectedTheme)

    if (tier.paidMember) {
        patreonUnlockables.classList.remove("d-none");
        patreonThemes.classList.remove("d-none");
        document.getElementById("patreonStatusText").textContent = tier.tier
        loadTheme();
    }
    else {
        patreonUnlockables.classList.add("d-none");
        patreonThemes.classList.add("d-none");
        document.getElementById("patreonStatusText").textContent = tier.isLoggedIn ? tier.tier : "Not logged in"
        selectedTheme = "default-theme";
        document.querySelector("body").className = "font default-theme";
        init_colors_dict(selectedTheme);
        updateToolbarThemeLogo();
        syncNightlyIndicator();
    }
    syncNightlyThemeVisibility();

    const hasCreateNewsAccess = tier?.tierNumber === 3 || tier?.tier === "Founder" || !!tier?.whitelisted;
    if (!hasCreateNewsAccess){
        //remove the button from the DOM entirely
        document.querySelector("#createCustomNews")?.remove();
    }

    if (tier.isLoggedIn) {
        document.querySelector(".user-name-and-logout-tool").classList.remove("d-none");
        document.getElementById("userToolName").textContent = tier.user.fullName;
        patreonToolLoginButton.classList.add("d-none");
    }
    else {
        document.querySelector(".user-name-and-logout-tool").classList.add("d-none");
        patreonToolLoginButton.classList.remove("d-none");
    }

    manageNewsStatus(tier);

    if (turningPointsFrequencyConfig) {
        const insiderOrFounder = tier?.tier === "Insider" || tier?.tier === "Founder";
        if (tier?.isLoggedIn && insiderOrFounder) {
            turningPointsFrequencyConfig.classList.remove("d-none");
        } else {
            turningPointsFrequencyConfig.classList.add("d-none");
        }
    }
}




function editModeHandler() {
    if (isDraftProfileSelected()) {
        const command = new Command("createDraftStaff", getDraftCreateData());
        command.execute();
        return;
    }

    let stats = "";
    document.querySelectorAll(".elegible").forEach(function (elem) {
        stats += elem.value + " ";
    });
    stats = stats.slice(0, -1);

    let id;
    if (document.querySelector(".clicked").dataset.driverid) {
        id = document.querySelector(".clicked").dataset.driverid;
    }
    let driverName = getName(document.querySelector(".clicked .name-div-edit-stats"));
    driverName = make_name_prettier(driverName);
    document.querySelector(".clicked").dataset.stats = stats;
    let globalMentality = 2
    let mentality = -1
    if (document.querySelector(".clicked").dataset.mentality0) {
        mentality = ""
        document.querySelectorAll(".mentality-level-indicator").forEach(function (elem, index) {
            mentality += elem.dataset.value + " "
            document.querySelector(".clicked").dataset["mentality" + index] = elem.dataset.value
            globalMentality += parseInt(elem.dataset.value)
        })
        mentality = mentality.slice(0, -1)
        globalMentality = Math.floor(globalMentality / 3)
    }
    document.querySelector(".clicked").dataset.globalMentality = globalMentality
    let new_ovr = calculateOverall(stats, typeOverall);
    document.querySelector(".clicked").childNodes[1].childNodes[0].textContent = new_ovr

    let retirement = document.querySelector(".actual-retirement").textContent
    let age = document.querySelector(".actual-age").textContent
    document.querySelector(".clicked").dataset.retirement = retirement;
    let ageGap = parseInt(document.querySelector(".clicked").dataset.age - age);
    document.querySelector(".clicked").dataset.age = age;
    let newName = document.querySelector("#driverStatsTitle textarea")?.value ?? document.querySelector("#driverStatsTitle").textContent;
    if (newName === document.querySelector(".clicked").dataset.name) {
        newName = "-1"
    }
    else {
        update_name(id, newName)
    }
    let newCode = document.querySelector("#driverCode textarea")?.value ?? document.querySelector("#driverCode").textContent;
    if (newCode === document.querySelector(".clicked").dataset.code) {
        newCode = "-1"
    }
    else {
        document.querySelector(".clicked").dataset.driverCode = newCode
    }
    let driverNum = document.querySelector(".number-holder").textContent;
    let wants1, superLicense, isRetired;
    document.querySelector(".clicked").dataset.number = driverNum;
    if (document.querySelector("#driverNumber1").checked) {
        wants1 = 1;
        document.querySelector(".clicked").dataset.numWC = 1;
    }
    else {
        wants1 = 0;
        document.querySelector(".clicked").dataset.numWC = 0;
    }
    if (document.querySelector("#retiredInput").checked) {
        isRetired = 1;
        document.querySelector(".clicked").dataset.isRetired = 1;
    }
    else {
        isRetired = 0;
        document.querySelector(".clicked").dataset.isRetired = 0;
    }
    document.querySelector(".clicked").dataset.numWC = wants1;
    if (document.getElementById("superLicense").checked) {
        superLicense = 1;
        document.querySelector(".clicked").dataset.superLicense = 1;
    }
    else {
        superLicense = 0;
        document.querySelector(".clicked").dataset.superLicense = 0;
    }
    let marketability = document.getElementById("marketabilityInput").value;
    let dataStats = {
        driverID: id,
        driver: driverName,
        statsArray: stats,
        typeStaff: typeEdit,
        retirement: retirement,
        age: ageGap,
        isRetired: isRetired,
        driverNum: driverNum,
        wants1: wants1,
        mentality: mentality,
        superLicense: superLicense,
        marketability: marketability,
        newName: newName,
        newCode: newCode,
        isGeneratedStaff: document.querySelector(".clicked").dataset.isGeneratedStaff,
        nationality: document.querySelector(".clicked").dataset.nationality ?? "",
        gender: document.querySelector(".clicked").dataset.gender ?? "",
        countryId: document.querySelector(".clicked").dataset.countryId ?? "",
        faceType: document.querySelector(".clicked").dataset.faceType ?? "",
        faceIndex: document.querySelector(".clicked").dataset.faceIndex ?? "",
        ageType: document.querySelector(".clicked").dataset.ageType ?? "",
    };


    const command = new Command("editStats", dataStats);
    command.execute();
}

function calendarModeHandler() {
    const raceArray = [];

    document.querySelectorAll(".race-calendar").forEach((race) => {
        let raceData = {
            trackId: race.dataset.trackid.toString(),
            rainPractice: race.dataset.rainP.toString(),
            rainQuali: race.dataset.rainQ.toString(),
            rainRace: race.dataset.rainR.toString(),
            type: race.dataset.type.toString(),
            state: race.dataset.state.toString(),
            isF2Race: race.dataset.isf2 ? Number(race.dataset.isf2) : 0,
            isF3Race: race.dataset.isf3 ? Number(race.dataset.isf3) : 0,
        };
        raceArray.push(raceData);
    });

    let dataCalendar = {
        racesData: raceArray
    };

    const command = new Command("editCalendar", dataCalendar);
    command.execute();
}

function regulationsModeHandler() {
    const data = gather_regulations_data();
    if (!data) {
        new_update_notifications("Regulations not loaded", "error");
        return;
    }
    const command = new Command("editRegulations", data);
    command.execute();
}

function teamsModeHandler() {

    let seasonObjData = document.querySelector("#seasonObjectiveInput").value;
    let longTermData = longTermObj;
    let longTermYearData = document.querySelector("#longTermInput").value;
    let teamBudgetData = document.querySelector("#teamBudgetInput").value.replace(/[$,]/g, "");
    let costCapTransactionData = originalCostCap - document.querySelector("#costCapInput").value.replace(/[$,]/g, "");
    let confidenceData = document.querySelector("#confidenceInput").value;
    let facilitiesData = gather_team_data()
    let pitCrew = gather_pit_crew()
    let engine = document.querySelector("#engineButton").dataset.value
    let data = {
        teamID: teamCod,
        facilities: facilitiesData,
        seasonObj: seasonObjData,
        longTermObj: longTermData,
        longTermYear: longTermYearData,
        teamBudget: teamBudgetData,
        costCapEdit: costCapTransactionData,
        confidence: confidenceData,
        pitCrew: pitCrew,
        engine: engine,
        teamName: default_dict[teamCod],
    }

    const command = new Command("editTeam", data);
    command.execute();
}

function performanceModeHandler() {
    let data;
    if (teamsEngine === "teams") {
        if (performanceDetailsMode === "expertise") {
            data = {
                teamID: teamSelected,
                expertise: gather_team_expertise_data(),
                teamName: document.querySelector(".selected").dataset.teamname
            }
            const command = new Command("editExpertise", data);
            command.execute();
            return;
        }
        if (performanceDetailsMode === "nextSeasonCar") {
            data = {
                teamID: teamSelected,
                expertise: gather_team_expertise_data(),
                teamName: document.querySelector(".selected").dataset.teamname
            }
            const command = new Command("editNextSeasonExpertise", data);
            command.execute();
            return;
        }
        let parts = {};
        let n_parts_designs = {};
        let loadouts = {}
        document.querySelectorAll(".part-performance[data-partid]").forEach(function (elem) {
            let part = elem.dataset.part;
            let partID = elem.dataset.partid;
            let loadout1 = elem.dataset.loadout1;
            let loadout2 = elem.dataset.loadout2;
            let stats = {};
            elem.querySelectorAll(".part-performance-stat").forEach(function (stat) {
                if (stat.dataset.attribute !== "-1") {
                    let statNum = stat.dataset.attribute;
                    let value = stat.querySelector("input").value.split(" ")[0];
                    stats[statNum] = value;
                }
            });
            stats["designEditing"] = elem.querySelector(".part-subtitle").dataset.editing
            parts[part] = stats;
            loadouts[partID] = [loadout1, loadout2]
        })
        document.querySelectorAll(".one-part").forEach(function (elem) {
            let designID = elem.querySelector(".one-part-name").dataset.designId
            let number = elem.querySelector(".n-parts").innerText.split("x")[1]
            n_parts_designs[designID] = number
        })
        data = {
            teamID: teamSelected,
            parts: parts,
            n_parts_designs: n_parts_designs,
            loadouts: loadouts,
            teamName: document.querySelector(".selected").dataset.teamname
        }

        const command = new Command("editPerformance", data);
        command.execute();
    }
    else if (teamsEngine === "engines") {
        if (document.getElementById("teamEngineConditionEditor") && !document.getElementById("teamEngineConditionEditor").classList.contains("d-none")) {
            data = {
                teamID: teamSelected,
                items: gather_engine_condition_data(),
                teamName: document.querySelector(".selected").dataset.teamname
            }
            const command = new Command("editEngineCondition", data);
            command.execute();
            return;
        }

        const engineData = gather_engines_data()
        const officialEngines = {}
        for (let engineId in engineData) {
            if (Number(engineId) <= 10) {
                officialEngines[engineId] = engineData[engineId]
            }
        }

        if (Object.keys(officialEngines).length) {
            const command = new Command("editEngine", { engines: officialEngines })
            command.execute()
        }

        const customEnginesData = gather_custom_engines_data()
        if (Object.keys(customEnginesData).length) {
            const command = new Command("customEngines", { enginesData: customEnginesData })
            command.execute()
        }
    }

}

export function first_show_animation() {
    let button = document.querySelector(".save-button")
    if (!firstShow) {
        firstShow = true;
        button.classList.add("first-show")
        setTimeout(function () {
            button.classList.remove('first-show');
        }, 3000);
    }
}

var saveButtonCustomHandler = null;

export function manageSaveButton(show, mode, customHandler) {
    let button = document.querySelector(".save-button")
    button.removeEventListener("click", editModeHandler);
    button.removeEventListener("click", calendarModeHandler);
    button.removeEventListener("click", regulationsModeHandler);
    button.removeEventListener("click", teamsModeHandler);
    button.removeEventListener("click", performanceModeHandler);
    if (saveButtonCustomHandler) {
        button.removeEventListener("click", saveButtonCustomHandler);
        saveButtonCustomHandler = null;
    }

    if (!show) {
        button.classList.add("d-none")
    }
    else {
        button.classList.remove("d-none")
        first_show_animation()
    }
    if (mode === "stats") {
        button.addEventListener("click", editModeHandler);
    }
    else if (mode === "calendar") {
        button.addEventListener("click", calendarModeHandler);
    }
    else if (mode === "regulations") {
        button.addEventListener("click", regulationsModeHandler);
    }
    else if (mode === "teams") {
        button.addEventListener("click", teamsModeHandler);
    }
    else if (mode === "performance") {
        button.addEventListener("click", performanceModeHandler);
    }
    else if (mode === "custom" && typeof customHandler === "function") {
        saveButtonCustomHandler = customHandler;
        button.addEventListener("click", saveButtonCustomHandler);
    }
}

export async function updateFront(data) {
    console.log("Received data from backend:", data);
    console.log(data);
    let responseTyppe = data.responseMessage
    let message = data.content
    let handler = messageHandlers[responseTyppe];
    if (handler) {
        handler(message);
    }
    if (data.noti_msg !== undefined) {
        new_update_notifications(data.noti_msg, "success");
    }
    if (data.isEditCommand !== undefined) {
        checkOpenSlideUp()
    }
    if (data.unlocksDownload !== undefined) {
        downloadSaveButton.classList.remove("hidden")
        // Only edits the user made count as unsaved changes. Work the editor does by itself
        // (generating news, automatic fixes) and errors don't, so reloading the save when
        // the game writes it never asks about changes the user didn't make.
        if (!data.autoChange && responseTyppe !== "Error") {
            markSaveDirty();
        }
    }
}

export function new_update_notifications(message, type = "success") {
    notificationsQueue.push(message);
    showNextNotification(type);
}

function showNextNotification(type) {
    if (isShowingNotification || notificationsQueue.length === 0) {
        return;
    }

    isShowingNotification = true;

    const nextMessage = notificationsQueue.shift();

    const footerNotification = document.querySelector('.footer-notification');
    footerNotification.innerHTML = nextMessage;
    if (type === "error") {
        footerNotification.classList.add('error');
    }
    else {
        footerNotification.classList.remove('error');
    }

    footerNotification.classList.add('show');

    if (type !== "error") {
        setTimeout(() => {
            footerNotification.classList.remove('show');

            isShowingNotification = false;
            //wait another 250ms
            setTimeout(() => {
                showNextNotification();
            }, 550);
        }, 4000);
    }

}

export function make_name_prettier(text) {
    const words = text.trim().split(/\s+/);

    if (words.length < 2) {
        return "";
    }

    const lastWord = words.pop();

    return lastWord.charAt(0).toUpperCase() + lastWord.slice(1).toLowerCase();  
}

function orderTeamTemplatesByStandings(standingsRows) {
    const parent = document.querySelector(".main-columns-drag-section.teams-columns");
    if (!parent) return;

    const templates = Array.from(parent.querySelectorAll(":scope > .team-template"));
    if (templates.length === 0) return;

    const positionByTeamId = new Map();
    if (Array.isArray(standingsRows)) {
        standingsRows.forEach((row) => {
            if (!Array.isArray(row) || row.length < 2) return;
            const teamId = Number(row[0]);
            const position = Number(row[1]);
            if (position <= 0) return;
            const prev = positionByTeamId.get(teamId);
            if (prev === undefined || position < prev) {
                positionByTeamId.set(teamId, position);
            }
        });
    }

    const decorated = templates.map((el, index) => {
        const staffSection = el.querySelector(".staff-section[data-teamid]");
        const teamId = staffSection ? Number(staffSection.dataset.teamid) : NaN;
        const position = positionByTeamId.get(teamId);
        return { el, index, teamId, position };
    });

    decorated.sort((a, b) => {
        const aPos = a.position ?? 999;
        const bPos = b.position ?? 999;
        return aPos - bPos || a.index - b.index;
    });

    const frag = document.createDocumentFragment();
    decorated.forEach(({ el }) => frag.appendChild(el));
    parent.appendChild(frag);
}


const messageHandlers = {
    "ERROR": (message) => {
        update_notifications(message[1], "error");
    },
    "Save loaded succesfully": (message) => {
        isSaveSelected = 1;
        resetJuniorView();
        viewerLoaded = false;
        remove_drivers();
        removeStatsDrivers();
        listenersStaffGroups();
        place_drivers(message);
        sortList("free-drivers");
        place_drivers_editStats(message);
    },
    "Junior grid fetched": (message) => {
        renderJuniorGrid(message);
    },
    "Drivers fetched": (message) => {
        remove_drivers();
        removeStatsDrivers();
        listenersStaffGroups();
        place_drivers(message);
        sortList("free-drivers");
        place_drivers_editStats(message);
        initFreeDriversElems();
        initStatsDrivers();
        selectPendingCreatedStaff();
    },
    "Staff fetched": (message) => {
        remove_drivers(true);
        removeStatsDrivers(true);
        place_staff(message);
        sortList("free-staff")
        place_staff_editStats(message);
        initFreeDriversElems();
        initStatsDrivers();
        selectPendingCreatedStaff();
    },
    "Random staff draft fetched": (message) => {
        loadRandomStaffDraft(message);
    },
    "Random draft forename fetched": (message) => {
        applyDraftForenameUpdate(message);
    },
    "Random staff attributes fetched": (message) => {
        applyDraftRandomAttributes(message);
    },
    "Draft country locale fetched": (message) => {
        applyCountryLocaleUpdate(message);
    },
    "Draft basic data created": (message) => {
        applyDraftBasicDataCreated(message);
    },
    "Tracks fetched": (message) => {
        loadSaveTracks(message);
    },
    "Calendar fetched": (message) => {
        load_calendar(message)
    },
    "Regulations fetched": (message) => {
        load_regulations(message)
    },
    "Engines fetched": (message) => {
        manage_engineStats(message[0]);
        update_engine_allocations(message);
    },
    "Contract fetched": (message) => {
        manage_modal(message);
    },
    "Year fetched": (message) => {
        latestSaveYear = Number(message);
        setPerformanceCurrentSeason(message);
        updatePreviousSeasonCalendarIcon(latestSaveYear);
        generateYearsMenu(message);
    },
    "Previous year teams standings fetched": (message) => {
        const standings = message?.standings || message;
        orderTeamTemplatesByStandings(standings);
    },
    "Numbers fetched": (message) => {
        loadNumbers(message);
    },
    "H2H fetched": (message) => {
        sprintsListeners();
        racePaceListener();
        qualiPaceListener()
        manage_h2h_bars(message);
    },
    "DriversH2H fetched": (message) => {
        load_drivers_h2h(message);
    },
    "H2HDriver fetched": (message) => {
        load_labels_initialize_graphs(message);
    },
    "Results fetched": (message) => {
        new_drivers_table(message[0]);
        new_load_drivers_table(message.slice(1));
        new_teams_table(message[0]);
        new_load_teams_table(message.slice(1));
    },
    "TeamData fetched": (message) => {
        fillLevels(message)
    },
    "Events to Predict Fetched": (message) => {
        placeRaces(message.slice(1))
    },
    "Events to Predict Modal Fetched": (message) => {
        placeRacesInModal(message.slice(1))
    },
    "Prediction Fetched": (message) => {
        predictDrivers(message.slice(1))
    },
    "Montecarlo Fetched": (message) => {
        loadMontecarlo(message.slice(1))
    },
    "Progress": (message) => {
        manageProgress(message.slice(1))
    },
    "Config": (message) => {
        manage_config(message)
        managePlayerNationalityPrompt(message?.playerNationality, message?.playerNationalityPromptDisabled)
        document.querySelector("#transferpill").click();
    },
    "Player nationality saved": (message) => {
        if (configCopy && typeof configCopy === "object") {
            configCopy.playerNationality = message?.nationality || null;
            configCopy.playerNationalityPromptDisabled = message?.dontAskAgain ? 1 : 0;
        }
        bootstrap.Modal.getInstance(document.getElementById("playerNationalityModal"))?.hide();
        if (message?.nationality) generateNews();
    },
    "24 Year": (message) => {
        manage_config(message, true)
    },
    "Performance fetched": (message) => {
        load_performance(message[0])
        load_attributes(message[1])
        if (message[2]) {
            load_attributes(message[2], "expertise")
        }
        if (message[3]) {
            load_attributes(message[3], "nextSeasonCar")
        }
        //wait 100 ms
        setTimeout(function () {
            order_by("overall")
        }, 100)

    },
    "Season performance fetched": (message) => {
        load_performance_graph(message)
    },
    "Parts stats fetched": (message) => {
        load_parts_stats(message[0])
        load_parts_list(message[1])
        update_max_design(message[2])
        if (message[3]) {
            load_team_expertise(message[3])
        }
        if (message[4]) {
            load_team_next_season_car(message[4])
        }
    },
    "Engine conditions fetched": (message) => {
        load_engine_conditions(message)
    },
    "Game Year": (message) => {
        manage_game_year(message)
    },
    "Game edition": (edition) => {
        manage_game_edition(edition)
    },
    "Part values fetched": (message) => {
        load_one_part(message)
    },
    "Team expertise fetched": (message) => {
        load_team_expertise(message)
    },
    "Team next season expertise fetched": (message) => {
        load_team_next_season_car(message)
    },
    "Cars fetched": (message) => {
        load_cars(message[0])
        load_car_attributes(message[1])
        if (message[2]) {
            load_car_attributes(message[2], "expertise")
        }
        if (message[3]) {
            load_car_attributes(message[3], "nextSeasonCar")
        }
        order_by("overall")
    },
    "Custom Engines fetched": (message) => {
        load_custom_engines(message.slice(1))
    },
    "Mod data fetched": (message) => {
      updateEditsWithModData(message)
      syncAduoTpToggles(message?.aduo_tp_enabled);
      syncMods2025Dependencies();
    },
    "Mod compatibility": (message) => {
        updateMod2025Blocking(message)
    },
    "News fetched": (message) => {
        place_news(message, newsAvailable)
        updateNewsYearsButton(message)
        askFixDoublePointsBug(message)
    },
    "News from season fetched": (message) => {
        place_news(message, newsAvailable)
    },
    "Save selected finished": async (message) => {
        await migrateLegacyNewsOnce();
        await promptPendingInjuryReturns();
        generateNews();
    },
    "Record fetched": (message) => {
        loadRecordsList(message)
    },
    "Team record fetched": (message) => {
        loadTeamRecordsList(message)
    },
    "Double points bug fixed": (message) => {
        refreshRecordsAfterDataChange();
    },
    "Season review data fetched": (message) => {
        populateSeasonReview(message)
    },
    "Session results fetched": (message) => {
        onSessionResultsFetched(message);
    }
};

async function promptPendingInjuryReturns() {
    try {
        const response = await new Command("checkPendingInjuryReturns", {}).promiseExecute();
        const pendingReturns = Array.isArray(response?.content) ? response.content : [];

        for (const injuryReturn of pendingReturns) {
            const openModal = document.querySelector('.modal.show:not(#confirmModal)');
            if (openModal) {
                await new Promise(resolve => openModal.addEventListener('hidden.bs.modal', resolve, { once: true }));
            }

            const returnRace = injuryReturn.expectedReturnCountry
                ? ` before the next race in ${injuryReturn.expectedReturnCountry}`
                : "";
            const ok = await confirmModal({
                title: "Driver ready to return",
                body: `${injuryReturn.injuredName} has recovered${returnRace}. Do you want to swap them back in for ${injuryReturn.reserveName} at ${injuryReturn.teamName}?`,
                confirmText: "Make the swap",
                cancelText: "Not now"
            });

            if (!ok) continue;

            await new Command("swapDrivers", {
                driver1ID: injuryReturn.injuredId,
                driver2ID: injuryReturn.reserveId,
                driver1: injuryReturn.injuredName,
                driver2: injuryReturn.reserveName
            }).promiseExecute();
            new Command("driversRefresh", {}).execute();
        }
    } catch (error) {
        console.error("Failed to check pending injury returns:", error);
    }
}

function removeLegacyKeys(base) {
    const lsNewsKey = `${base}_news`;
    const lsTPKey = `${base}_tps`;
    try {
        localStorage.removeItem(lsNewsKey);
        localStorage.removeItem(lsTPKey);
    } catch (e) {
        console.warn("[migrate] Failed to remove legacy keys:", e);
    }
}

async function migrateLegacyNewsOnce() {
    const base = getSaveName().split('.')[0];
    const lsFlagKey = `${base}_migration_v1_done`;
    const lsNewsKey = `${base}_news`;
    const lsTPKey = `${base}_tps`;

    // 1) Si ya está migrado, BORRAR SIEMPRE y salir
    if (localStorage.getItem(lsFlagKey) === "1") {
        removeLegacyKeys(base);
        return;
    }

    // 2) Leer posibles datos legacy
    const lsNewsTxt = localStorage.getItem(lsNewsKey);
    const lsTPTxt = localStorage.getItem(lsTPKey);

    // 3) Si no hay nada que migrar, marca flag y BORRA igual por si quedaron restos
    if (!lsNewsTxt && !lsTPTxt) {
        localStorage.setItem(lsFlagKey, "1");
        removeLegacyKeys(base);
        return;
    }

    // 4) Hay algo que migrar → pide al worker
    try {
        const resp = await new Command("migrateFromLocalStorage", {
            base,
            lsNewsTxt, // pueden ser null; el worker ya valida
            lsTPTxt
        }).promiseExecute();

        // Considera como éxito "Migration done" o "Already migrated" por si reintentas
        if (resp?.responseMessage === "Migration done" || resp?.responseMessage === "Already migrated") {
            localStorage.setItem(lsFlagKey, "1");
            removeLegacyKeys(base); // BORRA tras éxito
        } else {
            console.warn("[migrate] Unexpected response:", resp);
            // Si quieres ser agresivo igualmente:
            localStorage.setItem(lsFlagKey, "1");
            removeLegacyKeys(base);
        }
    } catch (e) {
        console.error("[migrate] Migration error (front):", e);
        // No marcamos flag en error para poder reintentar después.
        // Pero si quieres limpiar sí o sí, podrías optar por:
        // removeLegacyKeys(base);
    }
}


if (glowSpot && blockDiv) {
    const defaultPosition = {
        left: '50%',
        top: '0',
        transform: 'translateX(-50%)',
    };

    let restoreTimeout;

    const isLandingVisible = () => !blockDiv.classList.contains('disappear');

    const rootStyle = document.documentElement.style;
    const setGlowVars = (x, y) => {
        rootStyle.setProperty('--glow-x', x);
        rootStyle.setProperty('--glow-y', y);
    };

    const syncGlowVarsToGlowSpotCenter = () => {
        const rect = glowSpot.getBoundingClientRect();
        setGlowVars(`${rect.left + rect.width / 2}px`, `${rect.top + rect.height / 2}px`);
    };

    const resetGlowSpotPosition = () => {
        glowSpot.style.left = defaultPosition.left;
        glowSpot.style.top = defaultPosition.top;
        glowSpot.style.transform = defaultPosition.transform;
        syncGlowVarsToGlowSpotCenter();
    };

    const updateGlowSpotPosition = (event) => {
        if (!isLandingVisible()) {
            return;
        }

        glowSpot.classList.remove('glow-spot--off');
        const x = `${event.clientX}px`;
        const y = `${event.clientY}px`;
        glowSpot.style.left = x;
        glowSpot.style.top = y;
        glowSpot.style.transform = 'translate(-50%, -50%)';
        setGlowVars(x, y);
    };

    const fadeToDefaultPosition = () => {
        glowSpot.classList.add('glow-spot--off');

        clearTimeout(restoreTimeout);
        restoreTimeout = setTimeout(() => {
            resetGlowSpotPosition();
            glowSpot.classList.remove('glow-spot--off');
        }, 200);
    };

    const observer = new MutationObserver(() => {
        if (isLandingVisible()) {
            glowSpot.classList.remove('glow-spot--off');
        } else {
            fadeToDefaultPosition();
        }
    });

    observer.observe(blockDiv, { attributes: true, attributeFilter: ['class'] });

    resetGlowSpotPosition();
    window.addEventListener('mousemove', updateGlowSpotPosition);
}

export async function generateNews() {
    const patreonTier = await getUserTier();
    checkGenerableNews(patreonTier);

    // lanzar sin payload, el worker lee de DB
    new Command("generateNews", {}).execute();

    // loader UI (igual que antes si quieres)
    const newsView = document.getElementById("news");
    const loaderDiv = document.createElement('div');
    loaderDiv.classList.add('loader-div', 'general-news-loader');

    const loadingSpan = document.createElement('span');
    loadingSpan.textContent = "Updating news";
    const loadingDots = document.createElement('span');
    loadingDots.textContent = ".";
    loadingDots.classList.add('loading-dots');
    loadingSpan.textContent = "Updating news";
    loadingSpan.appendChild(loadingDots);


    setInterval(() => {
        if (loadingDots.textContent.length >= 3) loadingDots.textContent = ".";
        else loadingDots.textContent += ".";
    }, 500);

    const progressBar = document.createElement('div');
    progressBar.classList.add('ai-progress-bar');
    const progressDiv = document.createElement('div');
    progressDiv.classList.add('progress-div', 'general-news-progress-div');

    loaderDiv.appendChild(loadingSpan);
    progressBar.appendChild(progressDiv);
    loaderDiv.appendChild(progressBar);

    startGeneralNewsProgress(progressDiv);
    newsView.appendChild(loaderDiv);
}


export function startGeneralNewsProgress(progressDiv) {
    let width = 0;
    const id = setInterval(() => {
        if (!progressDiv?.isConnected) { clearInterval(id); return; }

        if (width >= 100) {
            clearInterval(id);
            return;
        }
        width++;
        progressDiv.style.width = width + '%';
    }, 150);

    progressDiv._progressIntervalId = id;
}

function update_engine_allocations(message) {
    let engine_map = {}
    message[1].forEach(function (team) {
        engine_map[team[0]] = team[1]
    })
    setEngineAllocations(engine_map)
    window.__ENGINE_ALLOCATIONS__ = engine_map

    for (let key in engine_names) {
        if (key > 10) {
            deleteEngineName(key)
        }
    }

    message[0].forEach(function (engine) {
        const engineId = Number(engine?.[0]);
        if (engineId > 10 || engineId === 10) {
            addEngineName(engineId, engine[2])
        }
    })
    window.__ENGINE_NAMES__ = { ...engine_names }

    reloadTables()
    updateEngineLabels()
}


function resizeWindowToHeight(mode) {
    if (mode === "11teams") {
        document.querySelectorAll(".main-resizable").forEach(function (elem) {
            elem.style.height = "720.5px"
            if (elem.id === "enginesPerformance") {
                elem.style.maxHeight = "720px"
            }
        })
        document.querySelectorAll(".staff-list").forEach(function (elem) {
            elem.style.height = "672px"
        })
        document.querySelectorAll(".parts-list").forEach(function (elem) {
            elem.classList.remove("noCustom")
        })
        document.getElementById("free-drivers").style.height = "672px"
        document.getElementById("free-staff").style.height = "672px"
    }
    else if (mode === "10teams") {
        document.querySelectorAll(".main-resizable").forEach(function (elem) {
            elem.style.height = "660px"
            if (elem.id === "enginesPerformance") {
                elem.style.maxHeight = "660px"
            }
        })
        document.querySelectorAll(".parts-list").forEach(function (elem) {
            elem.classList.add("noCustom")
        })
        document.querySelectorAll(".staff-list").forEach(function (elem) {
            elem.style.height = "612px"
        })
        document.getElementById("free-drivers").style.height = "612px"
        document.getElementById("free-staff").style.height = "612px"
    }
}

function manage_game_year(info) {
    let year = info[0]
    if (year === "24") {
        document.getElementById("year23").classList.remove("activated")
        document.getElementById("year24").classList.add("activated")
        document.getElementById("drs24").classList.remove("d-none")
        document.getElementById("drs24").dataset.attribute = "3"
        game_version = 2024
        setMaxRaces(40)
        manage_custom_team(info)
        document.querySelectorAll(".brake-cooling-replace").forEach(function (elem) {
            elem.textContent = "Tyre preservation"
        })
        document.querySelectorAll(".engine24").forEach(function (elem) {
            elem.classList.add("d-none")
        })
        document.querySelector(".only-mentality").classList.remove("d-none")

    }
    else if (year === "23") {
        resizeWindowToHeight("10teams")
        document.getElementById("year24").classList.remove("activated")
        document.getElementById("year23").classList.add("activated")
        document.getElementById("drs24").classList.add("d-none")
        document.getElementById("drs24").dataset.attribute = "-1"
        if (32 in combined_dict) {
            delete combined_dict[32]
        }
        game_version = 2023
        setMidGrid(10)
        setMaxRaces(23)
        setRelativeGrid(5)
        manage_custom_team([null, null])
        document.querySelectorAll(".brake-cooling-replace").forEach(function (elem) {
            elem.textContent = "Brake cooling"
        })
        document.querySelectorAll(".engine24").forEach(function (elem) {
            elem.classList.remove("d-none")
        })
        document.querySelector(".only-mentality").classList.add("d-none")
    }
    replace_modal_teams(game_version)
}

// The footer shows the game the save is from. F1 Manager 2022 saves use the 2023 setup
// (manage_game_year) and hide what 2022 can't do (elements with .game22-hidden).
function manage_game_edition(edition) {
    const is22 = edition === "22"
    document.body.classList.toggle("game-22", is22)
    document.getElementById("year22").classList.toggle("activated", is22)
    if (is22) {
        document.getElementById("year23").classList.remove("activated")
        document.getElementById("year24").classList.remove("activated")
        // Leave a tab that is hidden for this save
        if (document.getElementById("modpill").classList.contains("active")) {
            document.getElementById("transferpill")?.click()
        }
    }
}

function manage_custom_team(nameColor) {
    if (nameColor[1] !== null) {
        resizeWindowToHeight("11teams")
        custom_team = true
        combined_dict[32] = nameColor[1]
        abreviations_dict[32] = nameColor[1].slice(0, 3).toUpperCase()
        document.querySelectorAll(".ct-teamname").forEach(function (elem) {
            elem.dataset.teamshow = nameColor[1]
        })
        const command = new Command("updateCombinedDict", { teamID: 32, newName: nameColor[1] });
        command.execute();

        document.getElementById("customTeamTransfers").classList.remove("d-none")
        document.getElementById("customTeamPerformance").classList.remove("d-none")
        document.getElementById("customTeamDropdown").classList.remove("d-none")
        document.getElementById("customTeamComparison").classList.remove("d-none")
        document.getElementById("customTeamContract").classList.remove("d-none")
        document.getElementById("customizeTeam").classList.remove("d-none")
        document.querySelectorAll(".ct-replace").forEach(function (elem) {
            elem.textContent = nameColor[1].toUpperCase()
        })
        document.querySelectorAll(".custom-car-performance").forEach(function (elem) {
            elem.classList.remove("d-none")
        })
        replace_custom_team_color(nameColor[2], nameColor[3])
        setMidGrid(11)
        setRelativeGrid(4.54)
    }
    else {
        resizeWindowToHeight("10teams")
        custom_team = false
        document.getElementById("customTeamTransfers").classList.add("d-none")
        document.getElementById("customTeamPerformance").classList.add("d-none")
        document.getElementById("customTeamDropdown").classList.add("d-none")
        document.getElementById("customTeamComparison").classList.add("d-none")
        document.getElementById("customTeamContract").classList.add("d-none")
        document.getElementById("customizeTeam").classList.add("d-none")
        document.querySelectorAll(".custom-car-performance").forEach(function (elem) {
            elem.classList.add("d-none")
        })
        setMidGrid(10)
        setRelativeGrid(5)
        if (32 in combined_dict) {
            delete combined_dict[32]
        }
    }
}

function replace_custom_team_color(primary, secondary) {
    let root = document.documentElement;
    root.style.setProperty('--custom-team-primary', primary);
    root.style.setProperty('--custom-team-secondary', secondary);
    root.style.setProperty('--custom-team-primary-transparent', primary + "30");
    root.style.setProperty('--custom-team-secondary-transparent', secondary + "30");
    edit_colors_dict("320", primary)
    edit_colors_dict("321", secondary)
    document.getElementById("primarySelector").value = primary
    document.getElementById("secondarySelector").value = secondary
    document.getElementById("primaryReader").value = primary.toUpperCase()
    document.getElementById("secondaryReader").value = secondary.toUpperCase()
}


selectImageButton.addEventListener('click', () => {
    fileInput.click();
});



// Función para manejar la selección de archivo
fileInput.addEventListener('change', (event) => {
    let file = event.target.files[0];
    const reader = new FileReader();
    reader.onload = function () {
        tempImageData = reader.result;

        document.querySelector(".logo-preview").src = reader.result;
    };
    reader.readAsDataURL(file);
});

export function replace_custom_team_logo(path) {
    //if not image selected, return
    if (!path) {
        return;
    }
    // Si el string base64 no tiene el prefijo, se lo agregamos.
    if (!path.startsWith("data:image/")) {
        // Ajusta el tipo de imagen ("png", "jpeg", etc.) según corresponda.
        path = "data:image/png;base64," + path;
    }

    logos_disc[32] = path;
    document.querySelectorAll(".custom-replace").forEach(function (elem) {
        elem.src = path;
    });
    document.querySelector(".logo-preview").src = path;
}



document.querySelector(".gear-container").addEventListener("click", function () {
    let configDetailModal = new bootstrap.Modal(document.getElementById('configDetailModal'), {
        keyboard: false
    })
    syncSettingsNationality()
    configDetailModal.show()
})

function resetPlayerNationalityPrompt() {
    selectedPlayerNationality = null;

    const button = document.getElementById("playerNationalityButton");
    const flag = document.getElementById("playerNationalityFlag");
    const saveButton = document.getElementById("savePlayerNationalityButton");
    const dontAskCheckbox = document.getElementById("playerNationalityDontAsk");

    button.dataset.value = "";
    button.classList.remove("open");
    button.querySelector(".dropdown-label").textContent = "Select nationality";
    flag.src = "";
    flag.alt = "";
    flag.classList.add("d-none");
    dontAskCheckbox.checked = false;
    saveButton.disabled = true;
    saveButton.textContent = "Save";
}

function populateNationalityMenu(menu, button, flag, onSelect) {
    const countries = Object.entries(inverted_countries_abreviations || {})
        .filter(([code, name]) => /^[A-Z]{2}$/.test(code) && name)
        .sort((a, b) => String(a[1]).localeCompare(String(b[1])));

    const fragment = document.createDocumentFragment();
    countries.forEach(([code, name]) => {
        const item = document.createElement("a");
        item.className = "redesigned-dropdown-item";
        item.dataset.value = code;

        const itemFlag = document.createElement("img");
        itemFlag.src = getFlagUrl(code);
        itemFlag.alt = code;

        const label = document.createElement("span");
        label.textContent = name;

        item.append(itemFlag, label);
        item.addEventListener("click", () => {
            button.dataset.value = code;
            button.querySelector(".dropdown-label").textContent = name;
            button.classList.remove("open");
            flag.src = itemFlag.src;
            flag.alt = code;
            flag.classList.remove("d-none");
            onSelect(code);
        });
        fragment.appendChild(item);
    });
    menu.replaceChildren(fragment);
}

function initSettingsNationality() {
    const menu = document.getElementById("settingsNationalityMenu");
    const button = document.getElementById("settingsNationalityButton");
    const flag = document.getElementById("settingsNationalityFlag");
    populateNationalityMenu(menu, button, flag, () => { });
}

function syncSettingsNationality() {
    const button = document.getElementById("settingsNationalityButton");
    const flag = document.getElementById("settingsNationalityFlag");
    const nationality = configCopy?.playerNationality || "";
    const item = nationality ? document.querySelector(`#settingsNationalityMenu [data-value="${nationality}"]`) : null;

    button.dataset.value = item ? nationality : "";
    button.querySelector(".dropdown-label").textContent = item ? item.textContent : "Select nationality";
    flag.src = item ? item.querySelector("img").src : "";
    flag.alt = item ? nationality : "";
    flag.classList.toggle("d-none", !item);
}

function initPlayerNationalityPrompt() {
    const menu = document.getElementById("playerNationalityMenu");
    const button = document.getElementById("playerNationalityButton");
    const flag = document.getElementById("playerNationalityFlag");
    const saveButton = document.getElementById("savePlayerNationalityButton");
    const dontAskCheckbox = document.getElementById("playerNationalityDontAsk");
    if (!menu || !button || !flag || !saveButton || !dontAskCheckbox) return;

    const syncSaveButtonState = () => {
        saveButton.disabled = !selectedPlayerNationality && !dontAskCheckbox.checked;
    };

    populateNationalityMenu(menu, button, flag, (code) => {
        selectedPlayerNationality = code;
        syncSaveButtonState();
    });

    dontAskCheckbox.addEventListener("change", syncSaveButtonState);

    saveButton.addEventListener("click", async () => {
        const dontAskAgain = dontAskCheckbox.checked;
        if (!selectedPlayerNationality && !dontAskAgain) return;

        saveButton.disabled = true;
        saveButton.textContent = "Saving...";

        try {
            await new Command("setPlayerNationality", {
                nationality: selectedPlayerNationality || "",
                dontAskAgain
            }).promiseExecute();
        } catch (error) {
            console.error("Failed to save player nationality:", error);
            syncSaveButtonState();
            saveButton.textContent = "Save";
            new_update_notifications("Could not save the player nationality", "error");
        }
    });
}

function managePlayerNationalityPrompt(nationality, promptDisabled) {
    const modalElement = document.getElementById("playerNationalityModal");
    if (!modalElement) return;

    const normalizedNationality = String(nationality || "").trim().toUpperCase();
    const neverAskAgain = promptDisabled === true || Number(promptDisabled) === 1;
    if (/^[A-Z]{2}$/.test(normalizedNationality) || neverAskAgain) {
        bootstrap.Modal.getInstance(modalElement)?.hide();
        return;
    }

    resetPlayerNationalityPrompt();
    if (/^[A-Z]{2}$/.test(normalizedNationality)) {
        document.querySelector(`#playerNationalityMenu [data-value="${normalizedNationality}"]`)?.click();
    }
    bootstrap.Modal.getOrCreateInstance(modalElement, {
        backdrop: "static",
        keyboard: false
    }).show();
}

initPlayerNationalityPrompt();
initSettingsNationality();

function manage_config(info, year_config = false) {
    document.querySelector(".bi-gear-fill#settingsIcon").classList.remove("hidden")
    configCopy = info
    manage_config_content(info, year_config)
}

function replace_all_teams(info) {
    let teams = info["teams"]
    const alphatauri = teams["alphatauri"]
    const alpine = teams["alpine"]
    const alfa = teams["alfa"]
    const redbull = teams["redbull"] || "redbull"
    const aston = teams["aston"] || "aston"
    const williams = teams["williams"] || "williams"
    const haas = teams["haas"] || "haas"

    alphaTauriReplace(alphatauri)
    alpineReplace(alpine)
    williamsReplace(williams)
    haasReplace(haas)
    alfaReplace(alfa)
    redbullReplace(redbull)
    astonReplace(aston)
    update_logo("alpine", logos_configs[alpine], alpine)
    update_logo("williams", logos_configs[williams], williams)
    update_logo("haas", logos_configs[haas], haas)
    update_logo("alfa", logos_configs[alfa], alfa)
    update_logo("alphatauri", logos_configs[alphatauri], alphatauri)
    update_logo("redbull", logos_configs[redbull], redbull)
    update_logo("aston", logos_configs[aston], aston)

    // Notify other screens (e.g. transfers lineups circle) that team names/logos changed.
    document.dispatchEvent(new CustomEvent("teamsReplaced", { detail: { teams } }));
}

function manage_config_content(info, year_config = false) {
    if (info["renaultEngine"] === "honda") {
        setRenaultEnginePresentation("honda");
    }
    else {
        setRenaultEnginePresentation("renault");
    }
    replace_all_teams(info)
    if (!year_config) {
        let image = localStorage.getItem(`${saveName}_image`);
        if (image) {
            replace_custom_team_logo(image);
        }
        if (info["primaryColor"]) {
            replace_custom_team_color(info["primaryColor"], info["secondaryColor"])
        }
        if (info["frozenMentality"] === 1) {
            document.getElementById("freezeMentalityToggle").checked = true
        }
        else {
            document.getElementById("freezeMentalityToggle").checked = false
        }
        if (info["refurbish"] === 1) {
            document.getElementById("refurbishingToggle").checked = true
        }
        else {
            document.getElementById("refurbishingToggle").checked = false
        }
        if (info["freezeDevelopment"] === 1) {
            document.getElementById("freezeDevelopmentToggle").checked = true
        }
        else {
            document.getElementById("freezeDevelopmentToggle").checked = false
        }

        document.querySelector(`.team-logo-container[data-teamid="${info["playerTeam"]}"]`).classList.add("active")
        update_difficulty_info(info["triggerList"])
        update_mentality_span(info["frozenMentality"])
        update_refurbish_span(info["refurbish"])
        update_development_span(info["freezeDevelopment"])
        if (forceEditorMinimapColorsToggle) {
            forceEditorMinimapColorsToggle.checked = parseInt(info["forceEditorMinimapColors"] || 0, 10) === 1;
        }

        if (turningPointsFrequencySlider) {
            let presetIndex = info?.turningPointsFrequencyPreset;
            if (presetIndex === undefined || presetIndex === null) {
                presetIndex = defaultTurningPointsFrequencyPreset;
            }
            turningPointsFrequencySlider.value = String(presetIndex);
            updateTurningPointsFrequencyUI();
        }
    }
}

export function setRenaultEnginePresentation(engineMode) {
    const engineMenuItem = document.querySelector(".renault-engine-menu-item");
    const engineTitleText = document.querySelector(".renault-engine-title-text");
    const renaultLogo = document.querySelector(".renault-engine-logo");

    if (engineMode === "honda") {
        if (engineMenuItem) {
            engineMenuItem.textContent = "Honda";
        }
        if (engineTitleText) {
            engineTitleText.textContent = "HONDA";
        }
        if (renaultLogo) {
            renaultLogo.src = "../assets/images/logos/honda.png";
            renaultLogo.alt = "Honda logo";
        }
    }
    else {
        if (engineMenuItem) {
            engineMenuItem.textContent = "Renault";
        }
        if (engineTitleText) {
            engineTitleText.textContent = "RENAULT";
        }
        if (renaultLogo) {
            renaultLogo.src = "../assets/images/logos/renault.png";
            renaultLogo.alt = "Renault logo";
        }
    }

    const renaultEngineTitle = document.querySelector(".renault-engine-title");
    if (renaultEngineTitle) {
        renaultEngineTitle.classList.remove("engine-re", "engine-ho");
        renaultEngineTitle.classList.add(engineMode === "honda" ? "engine-ho" : "engine-re");
    }

    if (renaultLogo) {
        renaultLogo.style.display = "inline-block";
    }

}

export function updateJenzerToDams(mode = "dams") {
    if (mode === "dams") {
        logos_disc[30] = '../assets/images/logos/dams.png'
        combined_dict[30] = "DAMS (F3)"
    }
    else if (mode === "jenzer") {
        logos_disc[30] = '../assets/images/logos/jenzer.png'
        combined_dict[30] = "Jenzer Motorsport (F3)"
    }
}

document.querySelectorAll(".color-picker").forEach(function (elem) {
    let reader = elem.parentNode.querySelector(".color-reader")
    elem.addEventListener("input", function () {
        reader.value = elem.value.toUpperCase()
    })
    reader.value = elem.value.toUpperCase();
})

document.querySelectorAll(".color-reader").forEach(function (elem) {
    elem.addEventListener("input", function () {
        let picker = elem.parentNode.querySelector(".color-picker")
        picker.value = elem.value.toLowerCase()
    })
})

function update_difficulty_info(triggerList) {
    //iterate through the objetc
    for (let key in triggerList) {
        let value = triggerList[key];
        let nameSpan = document.getElementById(key)
        if (!nameSpan) continue;
        let status = nameSpan.parentNode.querySelector(".dif-status")
        let options;
        if (key === "lightDif"){
            options = weightDifConfig
        }
        else{
            options = defaultDifficultiesConfig
        }
        if (value < 0) {
            value = 0;
        }
        status.dataset.value = value;
        status.textContent = options[value].text;
        status.className = `dif-status ${options[value].className}`;
    }
}


function change_css_variables(oldVar, newVar) {
    let root = document.documentElement;
    let newVal = getComputedStyle(root).getPropertyValue(newVar).trim();
    root.style.setProperty(oldVar, newVal);
}

const { alphaTauriReplace, alpineReplace, williamsReplace, haasReplace, alfaReplace, redbullReplace, astonReplace } = createTeamReplacers({
    combined_dict,
    abreviations_dict,
    edit_colors_dict,
    change_css_variables
});

function replace_modal_teams(version) {
    if (version === 2024) {
        document.getElementById("alphaModalLogo").src = logos_configs["visarb"]
        document.getElementById("alphaModalLogo").className = "visarblogo non-changable"
        document.getElementById("alphaModalName").textContent = pretty_names["visarb"]
        document.getElementById("alfaModalLogo").src = logos_configs["stake"]
        document.getElementById("alfaModalName").textContent = pretty_names["stake"]
    }
    else if (version === 2023) {
        document.getElementById("alphaModalLogo").src = logos_configs["alphatauri"]
        document.getElementById("alphaModalLogo").className = "alphataurilogo non-changable"
        document.getElementById("alphaModalName").textContent = pretty_names["alphatauri"]
        document.getElementById("alfaModalLogo").src = logos_configs["alfa"]
        document.getElementById("alfaModalName").textContent = pretty_names["alfa"]
    }
}

//select all team-change-button
document.querySelectorAll(".team-change-button").forEach(function (elem) {
    elem.querySelectorAll("a").forEach(function (a) {
        a.addEventListener("click", function () {
            elem.querySelector("button span").textContent = a.textContent
            elem.querySelector("button").dataset.value = a.dataset.value
        })
    })
})

export function applyConfigFromEditorUI(overrides = {}) {
    let alphatauri = document.querySelector("#alphaTauriReplaceButton").querySelector("button").dataset.value
    let alpine = document.querySelector("#alpineReplaceButton").querySelector("button").dataset.value
    let williams = document.querySelector("#williamsReplaceButton").querySelector("button").dataset.value
    let haas = document.querySelector("#haasReplaceButton").querySelector("button").dataset.value
    let alfa = document.querySelector("#alfaReplaceButton").querySelector("button").dataset.value
    let redbull = document.querySelector("#redbullReplaceButton").querySelector("button").dataset.value
    let aston = document.querySelector("#astonReplaceButton").querySelector("button").dataset.value

    if (overrides && typeof overrides === "object") {
        if (typeof overrides.alphatauri === "string") alphatauri = overrides.alphatauri;
        if (typeof overrides.alpine === "string") alpine = overrides.alpine;
        if (typeof overrides.williams === "string") williams = overrides.williams;
        if (typeof overrides.haas === "string") haas = overrides.haas;
        if (typeof overrides.alfa === "string") alfa = overrides.alfa;
        if (typeof overrides.redbull === "string") redbull = overrides.redbull;
        if (typeof overrides.aston === "string") aston = overrides.aston;
    }

    let mentalityFrozen = 0;
    if (document.getElementById("freezeMentalityToggle").checked) {
        mentalityFrozen = 1;
    }
    let refurbish = 0;
    if (document.getElementById("refurbishingToggle").checked) {
        refurbish = 1;
    }
    let freezeDevelopment = 0;
    if (document.getElementById("freezeDevelopmentToggle").checked) {
        freezeDevelopment = 1;
    }
    let forceEditorMinimapColors = 0;
    if (forceEditorMinimapColorsToggle && forceEditorMinimapColorsToggle.checked) {
        forceEditorMinimapColors = 1;
    }
    let difficulty = 0;
    let disabledList = {}
    let triggerList = {}
    let playerTeam = managingTeamChanged ? document.querySelector(".team-logo-container.active").dataset.teamid : -1
    document.querySelectorAll(".dif-status").forEach(function (elem) {
        let id = elem.parentNode.querySelector(".dif-name").id
        triggerList[id] = elem.dataset.value
    })
    let data = {
        alphatauri: alphatauri,
        alpine: alpine,
        williams: williams,
        haas: haas,
        alfa: alfa,
        redbull: redbull,
        aston: aston,
        frozenMentality: mentalityFrozen,
        refurbish: refurbish,
        freezeDevelopment: freezeDevelopment,
        forceEditorMinimapColors: forceEditorMinimapColors,
        disabled: disabledList,
        triggerList: triggerList,
        playerTeam: playerTeam
    }

    const tpPresetIndex = parseInt(turningPointsFrequencySlider.value, 10);
    data.turningPointsFrequencyPreset = tpPresetIndex;

    changeTheme()
    if (custom_team) {
        data["primaryColor"] = document.getElementById("primarySelector").value
        data["secondaryColor"] = document.getElementById("secondarySelector").value
        replace_custom_team_color(data["primaryColor"], data["secondaryColor"])
    }
    reload_performance_graph()
    reload_h2h_graphs()

    if (isSaveSelected === 1) {
        const command = new Command("configUpdate", data);
        command.execute();
        let info = { teams: { alphatauri: alphatauri, alpine: alpine, williams: williams, haas: haas, alfa: alfa, redbull: redbull, aston: aston } }
        replace_all_teams(info)
        reloadTables()
        reload_performance_graph()
        reload_h2h_graphs()
        if (tempImageData) {
            localStorage.setItem(`${saveName}_image`, tempImageData);
        }

        replace_custom_team_logo(document.querySelector(".logo-preview").src)

        if (!configCopy || typeof configCopy !== "object") {
            configCopy = {};
        }
        if (!configCopy.teams || typeof configCopy.teams !== "object") {
            configCopy.teams = {};
        }
        configCopy.teams.alphatauri = alphatauri;
        configCopy.teams.alpine = alpine;
        configCopy.teams.williams = williams;
        configCopy.teams.haas = haas;
        configCopy.teams.alfa = alfa;
        configCopy.teams.redbull = redbull;
        configCopy.teams.aston = aston;
        configCopy.frozenMentality = mentalityFrozen;
        configCopy.refurbish = refurbish;
        configCopy.freezeDevelopment = freezeDevelopment;
        configCopy.forceEditorMinimapColors = forceEditorMinimapColors;
        configCopy.triggerList = triggerList;
        configCopy.turningPointsFrequencyPreset = tpPresetIndex;
        if (data.primaryColor) {
            configCopy.primaryColor = data.primaryColor;
            configCopy.secondaryColor = data.secondaryColor;
        }
        if (playerTeam !== -1) {
            configCopy.playerTeam = Number(playerTeam);
        }

        const nationality = document.getElementById("settingsNationalityButton").dataset.value;
        if (nationality && nationality !== configCopy.playerNationality) {
            new Command("setPlayerNationality", {
                nationality,
                dontAskAgain: configCopy.playerNationalityPromptDisabled === 1
            }).execute();
        }
    }
}

document.querySelector("#configDetailsButton").addEventListener("click", function () {
    applyConfigFromEditorUI();
})

async function askFixDoublePointsBug(message){
    const bugInfo = message.doublePointsBug;
    if (!bugInfo.result) return;
    if (localStorage.getItem(`${saveName}_doublePointsBugIgnored_${bugInfo.raceId}`) === 'true') {
        return;
    }
    const ok = await confirmModal({
        title: 'Fix Double Points Bug',
        body: 'The current save has a known issue with double points being awarded in certain races where a double DSQ Turning point happened. Do you want to fix this issue now?',
        confirmText: 'Yes, fix it',
        cancelText: 'No, ignore',
    })
    if (ok) {
        const command = new Command("fixDoublePointsBug", { raceId: bugInfo.raceId });
        command.execute();
    }
    else{
        //save in lcoalstorage a flag that he didn't want to fix the bug with raceid bugInfo.raceId
        localStorage.setItem(`${saveName}_doublePointsBugIgnored_${bugInfo.raceId}`, 'true');
    }
}

let isDownloadingSave = false;
let downloadSaveProgressStartedAt = 0;
let downloadSaveProgressValue = 0;
let downloadSaveProgressIntervalId = null;
let downloadSaveProgressTimeoutId = null;
let downloadSaveWorkerHandler = null;

function setDownloadSaveProgress(percent) {
    if (!downloadSaveProgressFill) return;
    const clamped = Math.max(0, Math.min(100, percent));
    downloadSaveProgressFill.style.width = `${clamped}%`;
}

function clearDownloadSaveWorkerHandler() {
    if (!downloadSaveWorkerHandler) return;
    dbWorker.removeEventListener("message", downloadSaveWorkerHandler);
    downloadSaveWorkerHandler = null;
}

function clearDownloadSaveProgressTimers() {
    if (downloadSaveProgressIntervalId !== null) {
        window.clearInterval(downloadSaveProgressIntervalId);
        downloadSaveProgressIntervalId = null;
    }
    if (downloadSaveProgressTimeoutId !== null) {
        window.clearTimeout(downloadSaveProgressTimeoutId);
        downloadSaveProgressTimeoutId = null;
    }
}

function resetDownloadSaveProgress() {
    clearDownloadSaveProgressTimers();
    clearDownloadSaveWorkerHandler();
    isDownloadingSave = false;
    downloadSaveProgressValue = 0;
    setDownloadSaveProgress(0);
    if (downloadSaveProgress) downloadSaveProgress.classList.add("hidden");
}

function startDownloadSaveProgressSimulation() {
    if (!downloadSaveProgress || !downloadSaveProgressFill) return;

    clearDownloadSaveProgressTimers();

    isDownloadingSave = true;
    downloadSaveProgressStartedAt = performance.now();
    downloadSaveProgressValue = 0;

    setDownloadSaveProgress(0);
    downloadSaveProgress.classList.remove("hidden");

    downloadSaveProgressIntervalId = window.setInterval(() => {
        if (!isDownloadingSave) return;

        const elapsed = performance.now() - downloadSaveProgressStartedAt;
        const fastPhase = Math.min(elapsed / 500, 1) * 45; // 0 -> 45 quickly
        const slowPhase = Math.min(Math.max(elapsed - 500, 0) / 4500, 1) * 50; // 45 -> 95 slower
        const target = Math.min(95, fastPhase + slowPhase);

        if (target > downloadSaveProgressValue) {
            downloadSaveProgressValue = target;
            setDownloadSaveProgress(downloadSaveProgressValue);
        }
    }, 100);

    downloadSaveProgressTimeoutId = window.setTimeout(() => {
        if (!isDownloadingSave) return;
        resetDownloadSaveProgress();
        new_update_notifications("Save export timed out.", "error");
    }, 20000);
}

function finishDownloadSaveProgress() {
    if (!downloadSaveProgress || !downloadSaveProgressFill) return;

    const elapsed = performance.now() - downloadSaveProgressStartedAt;
    const minVisibleMs = 700;
    const hideDelayMs = Math.max(250, minVisibleMs - elapsed);

    clearDownloadSaveProgressTimers();
    clearDownloadSaveWorkerHandler();
    isDownloadingSave = false;

    setDownloadSaveProgress(100);
    window.setTimeout(() => resetDownloadSaveProgress(), hideDelayMs);
}



function refreshRecordsExportCheckIcons() {
    if (!recordsSeasonExportMenu) return;

    recordsSeasonExportMenu.querySelectorAll(".redesigned-dropdown-item").forEach((item) => {
        const isSelected = recordsExportSelectedSeasons.has(Number(item.dataset.year));
        item.classList.toggle("active", isSelected);
        item.querySelector("i.bi-check")?.classList.toggle("unactive", !isSelected);
    });
}

function updateRecordsExportButtonLabel() {
    if (!recordsSeasonExportButton) return;

    const selected = Array.from(recordsExportSelectedSeasons).sort((a, b) => Number(b) - Number(a));
    const label = recordsSeasonExportButton.querySelector(".dropdown-label");
    if (!label) return;

    label.textContent = selected.length ? selected.join(", ") : "Select seasons";
}

function renderRecordsExportSeasonOptions(seasons) {
    if (!recordsSeasonExportMenu) return;

    recordsSeasonExportMenu.innerHTML = "";
    recordsExportSelectedSeasons = new Set();
    updateRecordsExportButtonLabel();

    seasons.forEach((season) => {
        const item = document.createElement("a");
        item.className = "redesigned-dropdown-item";
        item.href = "#";
        item.style.cursor = "pointer";
        item.dataset.year = String(season);
        const text = document.createElement("span");
        text.textContent = String(season);
        const icon = document.createElement("i");
        icon.classList.add("bi", "bi-check", "unactive");
        item.append(text, icon);

        item.addEventListener("click", (event) => {
            event.preventDefault();
            event.stopPropagation();

            if (recordsExportSelectedSeasons.has(season)) {
                recordsExportSelectedSeasons.delete(season);
            }
            else {
                recordsExportSelectedSeasons.add(season);
            }
            updateRecordsExportButtonLabel();
            refreshRecordsExportCheckIcons();
        });

        recordsSeasonExportMenu.appendChild(item);
    });

    refreshRecordsExportCheckIcons();
}

function loadRecordsExportOptions() {
    const command = new Command("recordsExportOptions", {});
    command.promiseExecute()
        .then((response) => {
            renderRecordsExportSeasonOptions(response.content || []);
        })
        .catch(() => {
            renderRecordsExportSeasonOptions([]);
        });
}

if (migrateResultsButton && migrateResultsMenu) {
    migrateResultsButton.addEventListener("click", function () {
        // Runs before the generic dropdown toggle, so "open" is not set yet when opening
        if (!this.classList.contains("open")) loadRecordsExportOptions();
    });
    migrateResultsMenu.addEventListener("click", function (event) {
        event.stopPropagation();
    });
}

if (exportRecordsSeasonsButton) {
    exportRecordsSeasonsButton.addEventListener("click", function () {
        const selectedSeasons = Array.from(recordsExportSelectedSeasons).sort((a, b) => Number(b) - Number(a));
        if (!selectedSeasons.length) {
            new_update_notifications("Select at least one season to export", "error");
            return;
        }

        const command = new Command("exportRecordsSeasons", { seasons: selectedSeasons });
        command.promiseExecute().then((response) => {
            const filename = `records-seasons-${new Date().toISOString().slice(0, 10)}.json`;
            const blob = new Blob([JSON.stringify(response.content, null, 2)], { type: "application/json" });
            saveAs(blob, filename);
            new_update_notifications("Seasons records exported", "success");
            migrateResultsButton.classList.remove("open");
        });
    });
}

if (importRecordsSeasonsButton && importRecordsSeasonsInput) {
    importRecordsSeasonsButton.addEventListener("click", function () {
        importRecordsSeasonsInput.click();
    });

    importRecordsSeasonsInput.addEventListener("change", function () {
        const file = this.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = () => {
            const archive = JSON.parse(String(reader.result || "{}"));
            const command = new Command("importRecordsSeasons", { archive });
            command.promiseExecute().then(() => {
                new Command("saveSelected", {}).execute();
                migrateResultsButton.classList.remove("open");
            });
        };
        reader.readAsText(file);
        this.value = "";
    });
}

function downloadExportedSave(command) {
    if (isDownloadingSave) return;

    startDownloadSaveProgressSimulation();

    downloadSaveWorkerHandler = async (msg) => {
        if (!isDownloadingSave) return;

        const response = msg?.data;
        if (!response) return;

        if (response.error) {
            console.error("Error exporting save:", response.error);
            resetDownloadSaveProgress();
            new_update_notifications("Error exporting save.", "error");
            return;
        }

        if (response.responseMessage !== "Database exported") return;

        try {
            const finalData = response?.content?.finalData;
            const metadata = response?.content?.metadata;
            const filename = metadata?.filename || saveName || "save.sav";

            if (finalData == null) {
                throw new Error("Missing exported data");
            }

            if (command === "panicDownload") {
                saveAs(new Blob([finalData], { type: "application/binary" }), filename);
                finishDownloadSaveProgress();
                return;
            }
            // Desktop: written straight into the game folder (with a backup); web: downloaded.
            const result = await deliverExportedSave(finalData, filename);
            if (result === "cancelled") {
                resetDownloadSaveProgress();
                return;
            }
            markSaveClean();
            finishDownloadSaveProgress();
        } catch (e) {
            console.error("Failed to download exported save:", e);
            resetDownloadSaveProgress();
            new_update_notifications("Error exporting save.", "error");
        }
    };

    dbWorker.addEventListener("message", downloadSaveWorkerHandler);
    dbWorker.postMessage({ command, data: {} });
}

if (downloadSaveIcon) {
    downloadSaveIcon.addEventListener("click", function () {
        downloadExportedSave("exportSave");
    })
}

if (panicDownloadButton) {
    panicDownloadButton.addEventListener("click", function () {
        downloadExportedSave("panicDownload");
    })
}



/**
 * checks if a save and a script have been selected to unlock the tool
 */
function check_selected() {
    if (isSaveSelected == 1 && scriptSelected == 1 && divBlocking == 1) {
        document.getElementById("blockDiv").classList.add("disappear")
        divBlocking = 0;
    }

}

h2hPill.addEventListener("click", function () {

    manageScripts("hide", "show", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(false)
})

viewPill.addEventListener("click", function () {
    if (!viewerLoaded) {
        viewerLoaded = true
        document.getElementById("reviewpill").click();
    }
    manageScripts("hide", "hide", "show", "hide", "hide", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(false)
})

driverTransferPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "show", "hide", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(false)
})

editStatsPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "show", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(true, "stats")
})

constructorsPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "show", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(true, "teams")
})


CalendarPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "hide", "show", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(true, "calendar")
})

regulationsPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "hide", "hide", "show", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(true, "regulations")
})

carPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "show", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(!viewingGraph, "performance")
})

modPill.addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "show")
    scriptSelected = 1
    check_selected()
    manageSaveButton(false)
})

newsPill.addEventListener("click", function () {
    manageScripts("show", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 1
    check_selected()
    manageSaveButton(false)
})

document.querySelector(".toolbar-logo-and-title").addEventListener("click", function () {
    manageScripts("hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide", "hide")
    scriptSelected = 0
    document.getElementById("blockDiv").classList.remove("disappear")    
    if (document.querySelector(".scriptPills.active")) {
        document.querySelector(".scriptPills.active").classList.remove("active")
    }
    divBlocking = 1;
    check_selected()
})

gamePill.addEventListener("click", function () {
    document.querySelector("#editorChanges").classList.add("d-none")
    document.querySelector("#gameChanges").classList.remove("d-none")
    document.querySelector("#patreonChanges").classList.add("d-none")
})

editorPill.addEventListener("click", function () {
    document.querySelector("#editorChanges").classList.remove("d-none")
    document.querySelector("#gameChanges").classList.add("d-none")
    document.querySelector("#patreonChanges").classList.add("d-none")
})

patreonPill.addEventListener("click", function () {
    document.querySelector("#patreonChanges").classList.remove("d-none")
    document.querySelector("#editorChanges").classList.add("d-none")
    document.querySelector("#gameChanges").classList.add("d-none")
})

if (turningPointsFrequencySlider) {
    updateTurningPointsFrequencyUI();
    turningPointsFrequencySlider.addEventListener("input", updateTurningPointsFrequencyUI);
}




document.getElementById("freezeMentalityToggle").addEventListener("change", function () {
    let value = this.checked;
    update_mentality_span(value)
});

function update_mentality_span(value) {
    let span = document.querySelector("#mentalitySpan")
    if (value) {
        span.className = "option-state frozen"
        span.textContent = "Frozen"
    } else {
        span.className = "option-state default"
        span.textContent = "Unfrozen"
    }
}

document.getElementById("refurbishingToggle").addEventListener("change", function () {
    let value = this.checked;
    update_refurbish_span(value)
});

function update_refurbish_span(value) {
    let span = document.querySelector("#refurbishSpan")
    if (value) {
        span.className = "option-state fixed"
        span.textContent = "Fixed"
    } else {
        span.className = "option-state default"
        span.textContent = "Default"
    }
}

document.getElementById("freezeDevelopmentToggle").addEventListener("change", function () {
    let value = this.checked;
    update_development_span(value)
    new Command("editFreezeDevelopment", { state: value ? 1 : 0 }).execute()
});

function update_development_span(value) {
    let span = document.querySelector("#developmentSpan")
    if (value) {
        span.className = "option-state frozen"
        span.textContent = "Frozen"
    } else {
        span.className = "option-state inactive"
        span.textContent = "Inactive"
    }
}

function manage_difficulty_warnings(level, triggerList) {
    const elements = [
        "defaultDif", "lightDif", "researchDif", "statDif", "designTimeDif", "buildDif"
    ];
    const selectedConfig = difficultyConfig[level] || difficultyConfig["default"];

    elements.forEach(id => {
        document.getElementById(id).classList.add("d-none");
    });

    selectedConfig.visible.forEach(id => {
        document.getElementById(id).classList.remove("d-none");
    });

    elements.forEach(id => {
        if (selectedConfig[id] && triggerList[id] !== -1) {
            const elementConfig = selectedConfig[id];
            const element = document.getElementById(id);
            element.className = elementConfig.className;
            element.textContent = elementConfig.text;
        }
        else if (triggerList[id] === -1) {
            document.getElementById(id).classList.add("disabled")
        }
    });

}

function load_difficulty_warnings(triggerList) {
    for (let id in triggerList) {
        let warn = document.getElementById(id)
        let difName = difficulty_dict[triggerList[id]]
        if (triggerList[id] !== -1) {
            warn.className = difficultyConfig[difName][id].className
            warn.textContent = difficultyConfig[difName][id].text
        }
        else {
            warn.classList.add("disabled")
        }
    }
}



document.querySelectorAll(".one-difficulty .bi-plus").forEach(function (elem) { 
    const title = elem.parentNode.parentNode
    const status = title.querySelector(".dif-status")
    const name = title.querySelector(".dif-name")
    let options;
    if (name.id === "lightDif") {
        options = weightDifConfig
    }
    else{
        options = defaultDifficultiesConfig
    }
    const optionKeys = Object.keys(options).map(Number).sort((a, b) => a - b);
    elem.addEventListener("click", function () {
        const actualValue = Number(status.dataset.value);
        const actualIndex = optionKeys.indexOf(actualValue);
        const safeIndex = actualIndex === -1 ? 0 : actualIndex;
        const newKeyIndex = (safeIndex + 1) % optionKeys.length;
        const newValue = optionKeys[newKeyIndex];
        status.dataset.value = newValue;
        status.textContent = options[newValue].text;
        status.className = `dif-status ${options[newValue].className}`;
    });
});

document.querySelectorAll(".one-difficulty .bi-dash").forEach(function (elem) { 
    const title = elem.parentNode.parentNode
    const status = title.querySelector(".dif-status")
    const name = title.querySelector(".dif-name")
    let options;
    if (name.id === "lightDif"){
        options = weightDifConfig
    }
    else{
        options = defaultDifficultiesConfig
    }
    const optionKeys = Object.keys(options).map(Number).sort((a, b) => a - b);
    elem.addEventListener("click", function () {
        const actualValue = Number(status.dataset.value);
        const actualIndex = optionKeys.indexOf(actualValue);
        const safeIndex = actualIndex === -1 ? 0 : actualIndex;
        const newKeyIndex = (safeIndex - 1 + optionKeys.length) % optionKeys.length;
        const newValue = optionKeys[newKeyIndex];
        status.dataset.value = newValue;
        status.textContent = options[newValue].text;
        status.className = `dif-status ${options[newValue].className}`;
    });
});


/**
 * Manages the stats of the divs associated with the pills
 * @param  {Array} divs array of state of the divs
 */
function manageScripts(...divs) {
    const newIndex = divs.findIndex(s => s === "show");
    const prevIndex = lastVisibleIndex;


    scriptsArray.forEach((div, i) => {

        div.ontransitionend = null;
        div.onanimationend = null;
        div.classList.remove("enter-from-right", "enter-from-left");

        if (i === newIndex) {
            div.classList.remove("unloaded");

            requestAnimationFrame(() => {
                div.classList.remove("hide");

                const enterClass = newIndex > prevIndex
                    ? "enter-from-right"
                    : "enter-from-left";


                div.classList.add(enterClass);

                div.onanimationend = () => {
                    div.classList.remove(enterClass);
                    div.onanimationend = null;
                };
            });

        } else {

            requestAnimationFrame(() => {
                div.classList.add("hide");
            });

            div.ontransitionend = (e) => {
                if (e.propertyName === "opacity" && div.classList.contains("hide")) {
                    div.classList.add("unloaded");
                    div.ontransitionend = null;
                }
            };
        }
    });

    lastVisibleIndex = newIndex >= 0 ? newIndex : lastVisibleIndex;
}

document.querySelector("#cancelDetailsButton").addEventListener("click", function () {
    manage_config_content(configCopy, false)
})






function manageNewsStatus(patreonTier) {
    const generateNews = checkGenerableNews(patreonTier);
    if (generateNews === "yes") {
        const newsgenerationEnded = document.querySelector('.news-generation-ended');
        if (newsgenerationEnded) {
            newsgenerationEnded.remove();
            const newsGrid = document.createElement('div');
            newsGrid.className = 'news-grid';
            document.querySelector('#news').appendChild(newsGrid);
            generateNews();
        }
    }

}

function checkGenerableNews(patreonTier) {
    let canGenerate = "no";
    newsAvailable.normal = false;
    newsAvailable.turning = false;
    if (patreonTier.paidMember) {
        canGenerate = "yes";
        if (patreonTier.tier === "Insider" || patreonTier.tier === "Founder") {
            newsAvailable.normal = true;
            newsAvailable.turning = true;
        }
        else if (patreonTier.tier === "Backer") {
            newsAvailable.normal = true;
            newsAvailable.turning = false;
        }
    }
    return canGenerate;
}


async function checkOpenSlideUp() {
    const tier = await getUserTier();
    if (tier.paidMember) return;

    const lastShownStr = localStorage.getItem('patreonModalLastShown');
    if (!canShowPatreonModal(lastShownStr)) {
        return;
    }

    const delaySec = 5;
    setTimeout(() => {
        showPatreonModal();
        localStorage.setItem('patreonModalLastShown', new Date().toISOString());
    }, delaySec * 1000);
}


function showPatreonModal() {
    patreonLogo.classList.add("open-slide-up")
    setTimeout(() => {
        patreonSlideUp.classList.add("open")
    }, 350);
}

slideUpClose.addEventListener('click', () => {
    patreonSlideUp.classList.remove("open");
    patreonLogo.className = "bi-custom-patreon close-slide-up"
});


function canShowPatreonModal(lastShown) {
    if (!lastShown) return true; // Nunca se mostró, podemos mostrarlo
    const last = new Date(lastShown).getTime();
    const now = Date.now();
    const diffDays = (now - last) / (1000 * 60 * 60 * 24);
    return diffDays >= 1;
}

init_colors_dict()
document.addEventListener('DOMContentLoaded', async () => {
    const hostname = window.location.hostname;
    const isNightly = hostname.includes("nightly");
    isNightlyHost = isNightly;
    versionNow = APP_VERSION;

    syncNightlyIndicator();

    if (isNightly) {
        const favicon = document.querySelector('link[rel="icon"]'); //testing
        if (favicon) favicon.href = "../assets/images/logoNightly.png";

        const tierInfo = await getUserTier();
        let restrictionMessage = null;
        const insiderOrFounder = tierInfo.tier === "Insider" || tierInfo.tier === "Founder";

        if (tierInfo.isLoggedIn && !insiderOrFounder) {
            restrictionMessage = "Please upgrade to the Insider or Founder tier on Patreon to access the nightly version.";
        } else if (!tierInfo.isLoggedIn) {
            restrictionMessage = "Please log in with your Patreon account to access the nightly version.";
        }

        if (restrictionMessage !== null) {
            nightlyBlock = true;
            const dropDiv = document.querySelector(".drop-div");
            dropDiv.removeEventListener("dragover", handleDragOver);
            dropDiv.removeEventListener("dragenter", handleDragEnter);
            dropDiv.removeEventListener("dragleave", handleDragLeave);
            dropDiv.removeEventListener("drop", handleDrop);
            document.getElementById("statusIcon").className = "bi bi-lock";
            document.getElementById("statusTitle").textContent = "Nightly version is only available for patrons.";
            document.getElementById("statusDesc").textContent = restrictionMessage;

            const recentsContainer = document.querySelector(".recents-container");
            if (recentsContainer) recentsContainer.remove();

            document.querySelectorAll(".script-view").forEach(div => {
                div.remove();
            });
        }

        const now = new Date();
        const day = String(now.getDate()).padStart(2, '0');
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const year = String(now.getFullYear());
        const shortBuildId = BUILD_ID.startsWith("dpl_")

            ? BUILD_ID.replace("dpl_", "").slice(0, 7)
            : BUILD_ID.slice(0, 7);
        versionNow = `${APP_VERSION.replace("-dev", "")}.nightly.${day}-${month}-${year}.${shortBuildId}`;
        //remove -dev from APP_VERSION

        versionPanel.classList.add("nightly");
    }

    updateToolbarThemeLogo();
    syncNightlyThemeVisibility();

    updateRateLimitsDisplay();

    const storedVersion = localStorage.getItem('lastVersion'); // Última versión guardada
    versionPanel.textContent = `${versionNow}`;
    heroVersionText.textContent = `v${versionNow}`;
    parchModalTitle.textContent = "Version " + versionNow + " patch notes"
    getPatchNotes()

    if (shouldShowPatchModal(storedVersion, versionNow)) {
        localStorage.setItem('lastVersion', versionNow); // Guardar nueva versión
        const patchModal = new bootstrap.Modal(document.getElementById('patchModal'));
        patchModal.show();
    }

    if (!isDesktop) {
        // The desktop app lists the saves from the game folder instead (desktopApp.js).
        let recents = await getRecentHandles();
        populateRecentHandles(recents);
    }


    let phrases = [
        "Change the contract of every staff available in game",
        "Customize your calendar however you want it",
        "Edit the attributes of each driver just how you want them",
        "Create your own custom engines",
        "Get stories from your save using AI",
        "Compare drivers and teams with detailed graphs",
        "Modify car performance to your liking",
        "Fix game-breaking issues with ease",
        "No installation required, works in your browser",
        "Honda, for the love of god, give Alonso a good engine for once",
        "Discover hidden stats and secrets in your save files",
        "Create your own custom characters",
        "Save past season's statistics to never lose them again",
        "Export and share your favourite created drivers with your friends",
        "Easily pick your save from the list of recent ones",
        "Customize the appearance of the tool to your liking",
        "Join the discord to get notified when new features are added",
        "Edit how good or bad a car is going to be for next season",
        "F*ck thermodynamics"
    
    ];

    //reorder them randomly
    phrases = phrases.sort(() => Math.random() - 0.5);

    const animatedText = document.getElementById('animatedText');
    const fakeText = document.querySelector('.fake-text');
    let phraseIndex = 0;

    const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    async function animateTextLoop() {
        while (true) {
            const currentPhrase = phrases[phraseIndex];
            fakeText.textContent = currentPhrase;

            // Typing phase
            for (let i = 0; i < currentPhrase.length; i++) {
                const char = currentPhrase[i];
                const span = document.createElement('span');
                span.className = 'char';
                span.textContent = char;
                animatedText.appendChild(span);
                await sleep(10); // Typing speed
            }

            // Wait phase (read time)
            await sleep(5000);

            // Deleting phase
            while (animatedText.firstChild) {
                if (animatedText.lastChild) {
                    animatedText.removeChild(animatedText.lastChild);
                }
                await sleep(8); // Deleting speed
            }

            // Move to next phrase
            phraseIndex = (phraseIndex + 1) % phrases.length;

            // Small pause before typing next one
            await sleep(200);
        }
    }

    // Clear initial text and start animation loop
    animatedText.innerHTML = '';
    animateTextLoop();
});

export async function updateRateLimitsDisplay() {
  try {
    const res = await apiFetch("/api/usage-today");
    if (!res.ok) return;

    const { used, limit, percentage } = await res.json();

    const fill = document.getElementById("limitBarFill");
    const text = document.getElementById("limitText");
    const container = document.getElementById("rateLimitContainer");

    //100% corresponds to not using any
    fill.style.width = `${100 - percentage}%`;

    // limpiar estados previos
    container.classList.remove(
      "rate-ok",
      "rate-warning",
      "rate-danger",
      "rate-blocked"
    );

    let message = "";
    let state = "";

    if (percentage === 0) {
        state = "rate-ok";
        message = "All requests available";
    } else if (percentage < 50) {
        state = "rate-ok";
        message = "Plenty of requests available";
    } else if (percentage < 80) {
        state = "rate-warning";
        message = "You're halfway through today's limit";
    } else if (percentage < 100) {
        state = "rate-danger";
        message = "Only a few requests left today";
    } else {
        state = "rate-blocked";
        message = "Daily limit reached";
    }

    container.classList.add(state);
    text.textContent = message;

  } catch (err) {
    console.error("Failed to update rate limits display:", err);
  }
}


const MS_PER_DAY = 24 * 60 * 60 * 1000;

function getRecentsTimeLabel(openedDate, now = new Date()) {
    const startNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOpened = new Date(openedDate.getFullYear(), openedDate.getMonth(), openedDate.getDate());
    let diffDays = Math.round((startNow - startOpened) / MS_PER_DAY);
    if (diffDays < 0) diffDays = 0;

    if (diffDays === 0) {
        return "Today";
    }
    if (diffDays === 1) {
        return "Yesterday";
    }
    return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
}

function populateRecentHandles(recents) {
    if (recents.length === 0) {
        const recentsContainer = document.querySelector(".recents-container");
        if (recentsContainer) recentsContainer.classList.add("d-none");
        return;
    }
    const recentList = document.getElementById("recentsList");
    recentList.innerHTML = ""; // Clear existing items

    recents.forEach(handle => {
        const listItem = document.createElement("div");
        listItem.className = "recent-file";

        const fileName = document.createElement("span");
        fileName.classList.add("file-name");
        fileName.textContent = handle.name;
        fileName.addEventListener("click", async () => {
            const fileHandle = handle.handle;
            let file;
            try {
                const hasPermission = await verifyPermission(fileHandle);
                if (!hasPermission) {
                    console.error("No permission to access the file:", handle.name);
                    return;
                }
                file = await withTimeout(fileHandle.getFile(), 3000);
            } catch (e) {
                console.error("Could not open recent file:", handle.name, e);
                new_update_notifications("Couldn't open this recent save. Drag and drop the file or select it manually.", "error");
                return;
            }
            processSaveFile(file);
            handle.lastOpened = new Date();
            updateTimeLabel();
            saveHandleToRecents(fileHandle).catch(e => console.error("Could not save file to recents:", e));
        });

        const lastOpened = document.createElement("span");
        lastOpened.classList.add("last-opened-time");
        const updateTimeLabel = () => {
            const openedDate = new Date(handle.lastOpened);
            lastOpened.textContent = getRecentsTimeLabel(openedDate);
        };

        updateTimeLabel();

        lastOpened.addEventListener("mouseenter", () => {
            lastOpened.textContent = "Remove";
        });

        lastOpened.addEventListener("mouseleave", () => {
            updateTimeLabel();
        });

        lastOpened.addEventListener("click", async () => {
            await removeRecentHandle(handle.name);
            listItem.remove();
            if (recentList.children.length === 0) {
                const recentsContainer = document.querySelector(".recents-container");
                if (recentsContainer) recentsContainer.classList.add("d-none");
            }
        });

        listItem.appendChild(fileName);
        listItem.appendChild(lastOpened);
        recentList.appendChild(listItem);
    });
}

// File System Access calls can hang without ever resolving in some Chrome versions
function withTimeout(promise, ms) {
    return Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error("File System Access call timed out")), ms))
    ]);
}

async function verifyPermission(fileHandle) {
    const options = { mode: 'read' };

    if ((await withTimeout(fileHandle.queryPermission(options), 3000)) === 'granted') {
        return true;
    }

    if ((await fileHandle.requestPermission(options)) === 'granted') {
        return true;
    }

    return false;
}

function createMarqueeItem(name, tier) {
    const span = document.createElement("span");
    span.textContent = name;
    span.classList.add(tier);
    return span;
}

function updateToolbarThemeLogo() {
    const logoImg = document.querySelector(".toolbar-logo");
    if (!logoImg) return;

    const titleSpans = document.querySelectorAll(".toolbar-title > span");
    const setToolbarTitle = (lines = ["DB", "EDITOR"]) => {
        titleSpans.forEach((span, index) => {
            span.textContent = lines[index] || "";
        });
    };

    const bodyThemeClass = Array.from(document.body.classList).find(className => className.endsWith("-theme"));
    const appliedTheme = (bodyThemeClass || selectedTheme || "").toLowerCase();
    setToolbarTitle();

    Object.values(themeToolbarLogos).forEach((meta) => {
        if (meta?.className) logoImg.classList.remove(meta.className);
    });

    if (!hasPatreonThemeAccess) {
        logoImg.src = "../assets/images/logoVector.svg";
        return;
    }

    const themeKey = Object.keys(themeToolbarLogos).find((key) => appliedTheme.includes(key.replace("-theme", "")));
    if (themeKey) {
        const meta = themeToolbarLogos[themeKey];
        logoImg.src = meta.src;
        if (meta.className) logoImg.classList.add(meta.className);
        if (meta.titleLines) setToolbarTitle(meta.titleLines);
        return;
    }

    logoImg.src = "../assets/images/logoVector.svg";
}

function syncNightlyIndicator() {
    const titleEl = document.querySelector(".toolbar-title");
    if (!titleEl) return;

    const shouldShow = isNightlyHost;
    titleEl.classList.toggle("nightly", shouldShow);

    const existingIcon = titleEl.querySelector(".nightly-icon");
    if (shouldShow) {
        if (!existingIcon) {
            const moonIcon = document.createElement("i");
            moonIcon.className = "bi bi-moon-fill nightly-icon";
            titleEl.appendChild(moonIcon);
        }
    } else {
        if (existingIcon) existingIcon.remove();
    }
}

function syncNightlyThemeVisibility() {
    const nightlyCard = document.querySelector('.one-theme[data-theme="nightly-theme"]');
    if (!nightlyCard) return;

    const showNightlyTheme = isNightlyHost && hasPatreonThemeAccess;
    nightlyCard.classList.toggle("d-none", !showNightlyTheme);

    if (!showNightlyTheme && selectedTheme === "nightly-theme") {
        selectedTheme = "default-theme";
        localStorage.removeItem("theme");
        document.body.className = "font default-theme";
        init_colors_dict(selectedTheme);
        updateToolbarThemeLogo();
    }
}


document.querySelectorAll(".one-theme").forEach(function (elem) {
    elem.addEventListener("click", function () {
        if (!hasPatreonThemeAccess) return;
        if (elem.dataset.theme === "nightly-theme" && !isNightlyHost) return;
        selectedTheme = elem.dataset.theme
        document.querySelector(".one-theme.active").classList.remove("active")
        elem.classList.add("active")
        changeTheme()
    })
});

function changeTheme() {
    document.querySelector("body").className = `font ${selectedTheme}`
    localStorage.setItem("theme", selectedTheme)
    init_colors_dict(selectedTheme)
    updateToolbarThemeLogo()
    syncNightlyIndicator()
    reload_performance_graph()
    reload_h2h_graphs()

}

function loadTheme() {
    let theme = localStorage.getItem("theme")
    const savedThemeButton = theme ? document.querySelector(`.one-theme[data-theme="${theme}"]`) : null;

    if (!theme && isNightlyHost && hasPatreonThemeAccess) {
        theme = "nightly-theme"
    }

    if (theme === "nightly-theme" && !isNightlyHost) {
        theme = null;
        localStorage.removeItem("theme");
    }

    selectedTheme = savedThemeButton ? theme : (theme === "nightly-theme" ? "nightly-theme" : "default-theme")
    document.querySelector("body").className = `font ${selectedTheme}`

    const activeTheme = document.querySelector(".one-theme.active")
    if (activeTheme) {
        activeTheme.classList.remove("active")
    }

    const currentThemeButton = document.querySelector(`.one-theme[data-theme="${selectedTheme}"]`)
    if (currentThemeButton) {
        currentThemeButton.classList.add("active")
    }

    if (theme && !savedThemeButton) {
        localStorage.removeItem("theme")
    }
    init_colors_dict(selectedTheme)
    updateToolbarThemeLogo()
    syncNightlyIndicator()
    syncNightlyThemeVisibility()
    reload_performance_graph()
    reload_h2h_graphs()
}

/**
 * Verifies if the patch modal should be shown
 * @param {string|null} storedVersion - Version stored in localStorage
 * @param {string} versionNow - Current version of the app
 * @returns {boolean} - True if the modal should be shown, false otherwise
 */
function shouldShowPatchModal(storedVersion, versionNow) {
    if (!storedVersion) return true; // Si no hay una versión guardada, mostrar el modal

    const storedParts = storedVersion.split('.').map(Number);
    const currentParts = versionNow.split('.').map(Number);

    return storedParts[0] < currentParts[0] || storedParts[1] < currentParts[1];
}

document.querySelectorAll(".team-logo-container").forEach(function (elem) {
    elem.addEventListener("click", function () {
        let active = document.querySelector(".team-logo-container.active")
        managingTeamChanged = true
        if (active) {
            active.classList.remove("active")
        }
        elem.classList.add("active")
    })
});


export async function confirmModal({
    title,
    body,
    confirmText,
    cancelText
}) {
    const modalEl = document.getElementById('confirmModal');
    const bsModal = new bootstrap.Modal(modalEl, { keyboard: false });

    // Elementos
    const confirmTitle = modalEl.querySelector('.modal-title');
    const confirmBody = modalEl.querySelector('.modal-body p');
    const confirmBtn = modalEl.querySelector('.confirm-modal');
    const cancelBtn = modalEl.querySelector('.close-modal');

    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmBody) confirmBody.textContent = body;

    if (confirmBtn) {
        if (confirmText) {
            confirmBtn.textContent = confirmText;
            confirmBtn.classList.remove('d-none');
        } else {
            confirmBtn.classList.add('d-none');
        }
    }

    if (cancelBtn) {
        if (cancelText) {
            cancelBtn.textContent = cancelText;
            cancelBtn.classList.remove('d-none');
        } else {
            cancelBtn.classList.add('d-none');
        }
    }

    return new Promise((resolve) => {
        let clicked = false;
        const controller = new AbortController();
        const { signal } = controller;

        confirmBtn?.addEventListener('click', () => {
            clicked = true;
            resolve(true);
            bsModal.hide();
        }, { once: true, signal });

        cancelBtn?.addEventListener('click', () => {
            clicked = true;
            resolve(false);
            bsModal.hide();
        }, { once: true, signal });

        modalEl.addEventListener('hidden.bs.modal', () => {
            if (!clicked) resolve(false);
            controller.abort();
        }, { once: true });

        bsModal.show();
    });
}

document.querySelectorAll(".redesigned-dropdown").forEach(dropdown => {
    dropdown.addEventListener("click", function (e) {
        e.stopPropagation();

        document.querySelectorAll(".redesigned-dropdown.open").forEach(openDropdown => {
            // Keep a parent dropdown open when the clicked dropdown lives inside its menu
            if (openDropdown !== dropdown && !openDropdown.parentElement.contains(dropdown)) {
                openDropdown.classList.remove("open");
            }
        });

        dropdown.classList.toggle("open");
    });
});

document.addEventListener("click", function () {
    document.querySelectorAll(".redesigned-dropdown.open").forEach(openDropdown => {
        openDropdown.classList.remove("open");
    });
});

export function attachHold(btn, el, step = 1, opts = {}) {
    // min/max can be functions when the limit depends on the loaded save
    const getMin = () => (typeof opts.min === 'function' ? opts.min() : (opts.min ?? -Infinity));
    const getMax = () => (typeof opts.max === 'function' ? opts.max() : (opts.max ?? Infinity));
    const progressEl = opts.progressEl ?? null;
    const values = Array.isArray(opts.values) && opts.values.length ? opts.values.slice() : null;
    const loop = !!opts.loop;
    const onChange = typeof opts.onChange === 'function' ? opts.onChange : () => { };
    const getStep = typeof opts.getStep === 'function' ? opts.getStep : (() => step);

    // NUEVO: Permitimos pasar una función de formateo
    const format = opts.format || ((v) => v);

    const initialDelay = opts.initialDelay ?? 400;
    const tiers = opts.tiers ?? [
        [0, 250],
        [750, 150],
        [1500, 80],
        [3000, 40],
    ];

    let timer, start;

    const getText = () => (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') ? (el.value ?? '') : (el.innerText ?? '');

    const setText = (txt) => {
        // NUEVO: Aplicamos el formato si es un número
        const valToDisplay = (typeof txt === 'number') ? format(txt) : txt;

        if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
            el.value = String(valToDisplay);
            el.dispatchEvent(new Event('input', { bubbles: true }));
        } else {
            const current = el.innerText || '';
            if (/-?\d+(\.\d+)?/.test(current) && typeof txt === 'number') {
                // Nota: Aquí el replace es delicado con formatos, 
                // para tu caso de Input suele bastar con la línea de arriba (el.value = ...)
                // pero si usas span, reemplazamos todo para evitar romper el formato parcial.
                el.innerText = String(valToDisplay);
            } else {
                el.innerText = String(valToDisplay);
            }
        }
    };

    const getNum = () => {
        if (values) return NaN;
        let raw = getText();

        // NUEVO: Eliminamos las comas antes de intentar parsear el número
        // Esto permite que "100,000" se convierta en "100000" para el cálculo
        raw = String(raw).replace(/,/g, '');

        const m = raw.match(/-?\d+(\.\d+)?/);
        return m ? parseFloat(m[0]) : 0;
    };

    const setNum = (val) => {
        const clamped = Math.max(getMin(), Math.min(getMax(), val));
        setText(clamped);
        updateProgress(clamped);
        onChange(clamped, currentPercent(clamped)); // Devuelve el valor numérico limpio
    };

    // ... El resto de funciones (findCurrentIndex, setIndex, etc.) se mantienen igual ...
    // Solo asegúrate de copiar el resto de tu lógica original aquí abajo.

    const findCurrentIndex = () => {
        const raw = String(getText()).trim();
        let idx = values.findIndex(v => String(v) === raw);
        if (idx === -1) {
            const numMatch = raw.replace(/,/g, '').match(/-?\d+(\.\d+)?/); // Ajuste aquí también por si acaso
            if (numMatch) {
                const num = parseFloat(numMatch[0]);
                idx = values.findIndex(v => Number(v) === num);
            }
        }
        return idx === -1 ? 0 : idx;
    };

    const setIndex = (i) => {
        const len = values.length;
        let next = i;
        if (loop) {
            next = ((i % len) + len) % len;
        } else {
            next = Math.max(0, Math.min(len - 1, i));
        }
        const val = values[next];
        setText(val);
        updateProgress(next, true);
        onChange(val, currentPercent(val, true));
        return next;
    };

    const pickInterval = (heldMs) => {
        let ms = tiers[0][1];
        for (const [t, interval] of tiers) {
            if (heldMs >= t) ms = interval; else break;
        }
        return ms;
    };

    const currentPercent = (valOrIdx, isIndex = false) => {
        if (values) {
            const len = values.length;
            if (len <= 1) return 100;
            const idx = isIndex ? valOrIdx : values.findIndex(v => String(v) === String(valOrIdx));
            const i = idx < 0 ? 0 : idx;
            return Math.round((i / (len - 1)) * 100);
        }
        const min = getMin();
        const max = getMax();
        if (max > min) {
            const v = Number(valOrIdx);
            const p = ((v - min) / (max - min)) * 100;
            return Math.round(Math.max(0, Math.min(100, p)));
        }
        return 0;
    };

    const updateProgress = (valOrIdx, isIndex = false) => {
        if (!progressEl) return;
        const p = currentPercent(valOrIdx, isIndex);
        progressEl.style.width = p + '%';
        progressEl.ariaValueNow = String(p);
    };

    const tick = (heldMs = 0) => {
        if (values) {
            const cur = findCurrentIndex();
            setIndex(cur + (step >= 0 ? +1 : -1));
        } else {
            const cur = getNum();
            setNum(cur + getStep(heldMs, step));
        }
    };

    const startLoop = () => {
        start = performance.now();
        tick(0);
        const loopFn = () => {
            const held = performance.now() - start;
            timer = setTimeout(() => {
                tick(held);
                loopFn();
            }, pickInterval(held));
        };
        timer = setTimeout(loopFn, initialDelay);
    };

    const stopLoop = () => {
        clearTimeout(timer);
        timer = null;
    };

    const downEv = 'onpointerdown' in window ? 'pointerdown' : 'mousedown';
    const upEv = 'onpointerup' in window ? 'pointerup' : 'mouseup';
    const leaveEv = 'onpointerleave' in window ? 'pointerleave' : 'mouseleave';
    const cancelEv = 'pointercancel';

    btn.addEventListener(downEv, (e) => { e.preventDefault(); startLoop(); });
    document.addEventListener(upEv, stopLoop, true);
    document.addEventListener(cancelEv, stopLoop, true);
    btn.addEventListener(leaveEv, stopLoop, true);
}
