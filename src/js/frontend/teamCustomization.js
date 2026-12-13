// Team editor: lets the user restyle any F1 team for the editor (name, logo, colours) and,
// on F1 Manager 24, paint the team's dots on the in-game minimap with the editor colour.
//
// The editor already had "presets" (Alpine -> Andretti, Alfa Romeo -> Audi, ...) for some teams,
// handled by teamReplacements.js. A "custom" style is applied on top of a team's base preset:
// static elements are tagged in index.html with `team-logo-slot-<id>` / `team-name-slot-<id>`,
// and the screens that build team logos in JS ask `getCustomTeamLogo()` first.
import { combined_dict, abreviations_dict, logos_disc } from "./config";
import { Command } from "../backend/command.js";
import {
    names_configs, pretty_names, logos_configs, logos_classes_configs, abreviations_for_replacements
} from "./teamReplacements.js";

export const CUSTOM_STYLE = "custom";
const CUSTOM_TEAM_ID = 32;
const LOGO_MAX_SIZE = 256;

// id -> base key (the value stored in the save config) and the CSS variable prefix of its colours
export const EDITOR_TEAMS = [
    { id: 1, key: "ferrari", css: "ferrari", label: "Ferrari", presets: [] },
    { id: 2, key: "mclaren", css: "mclaren", label: "McLaren", presets: [] },
    { id: 3, key: "redbull", css: "redbull", label: "Red Bull", presets: ["redbull", "ford"] },
    { id: 4, key: "mercedes", css: "mercedes", label: "Mercedes", presets: [] },
    { id: 5, key: "alpine", css: "alpine", label: "Alpine", presets: ["alpine", "andretti", "renault", "lotus", "cadillac"] },
    { id: 6, key: "williams", css: "williams", label: "Williams", presets: ["williams", "bmw"] },
    { id: 7, key: "haas", css: "haas", label: "Haas", presets: ["haas", "toyota"] },
    { id: 8, key: "alphatauri", css: "alphatauri", label: "Alpha Tauri", presets: ["alphatauri", "visarb", "toyota", "hugo", "porsche", "brawn"] },
    { id: 9, key: "alfa", css: "alfa", label: "Alfa Romeo", presets: ["alfa", "stake", "sauber", "audi"] },
    { id: 10, key: "aston", css: "aston", label: "Aston Martin", presets: ["aston", "racingpoint", "jordan"] },
];

const teamById = new Map(EDITOR_TEAMS.map((t) => [t.id, t]));
const BASE_NAMES = { ferrari: "Ferrari", mclaren: "McLaren", mercedes: "Mercedes" };
const BASE_LOGOS = {
    ferrari: "../assets/images/logos/ferrari.png",
    mclaren: "../assets/images/logos/mclaren.png",
    mercedes: "../assets/images/logos/mercedes.png",
};

// Values the editor shows for a team before any custom style, to put them back
const originalCombined = {};
const originalAbbreviations = {};
const originalColors = {};
const originalLogoElements = new WeakMap();

// Custom styles currently applied: id -> { name, primary, secondary, logo }
const appliedStyles = new Map();

let colorsDictEditor = null;

export function initTeamCustomization({ edit_colors_dict }) {
    colorsDictEditor = edit_colors_dict;
    for (const team of EDITOR_TEAMS) {
        originalCombined[team.id] = combined_dict[team.id];
        originalAbbreviations[team.id] = abreviations_dict[team.id];
    }
}

export function getEditorTeam(id) {
    return teamById.get(Number(id)) || null;
}

/** Logo uploaded by the user for a team with a custom style, or null. */
export function getCustomTeamLogo(teamId) {
    return appliedStyles.get(Number(teamId))?.logo || null;
}

export function hasCustomTeamStyle(teamId) {
    return appliedStyles.has(Number(teamId));
}

/** Name shown by the editor for a preset or custom style of a team. */
export function styleDisplayName(team, style, custom) {
    if (style === CUSTOM_STYLE) return (custom?.name || team.label).trim();
    return pretty_names[style] || BASE_NAMES[style] || team.label;
}

export function styleLogo(team, style, custom) {
    if (style === CUSTOM_STYLE && custom?.logo) return custom.logo;
    const key = style === CUSTOM_STYLE ? team.key : style;
    return logos_configs[key] || BASE_LOGOS[key] || logos_disc[team.id];
}

// Where versions before logos were stored in the save kept them, in the browser
export function logoStorageKey(saveName, teamId) {
    return `${saveName}_teamLogo_${teamId}`;
}

// ------------------------------------------------------------------ colours

function setTeamColors(team, primary, secondary) {
    const root = document.documentElement;
    if (!(team.id in originalColors)) {
        originalColors[team.id] = {};
    }
    root.style.setProperty(`--${team.css}-primary`, primary);
    root.style.setProperty(`--${team.css}-secondary`, secondary);
    root.style.setProperty(`--${team.css}-primary-transparent`, primary + "30");
    root.style.setProperty(`--${team.css}-secondary-transparent`, secondary + "30");
    applyColorsDict(team.id, primary, secondary);
}

function applyColorsDict(teamId, primary, secondary) {
    if (!colorsDictEditor) return;
    colorsDictEditor(`${teamId}0`, primary);
    colorsDictEditor(`${teamId}1`, secondary);
}

/** Charts read team colours from colors_dict, which is rebuilt when the theme changes. */
export function reapplyCustomColorsDict() {
    appliedStyles.forEach((style, teamId) => applyColorsDict(teamId, style.primary, style.secondary));
}

function clearTeamColors(team) {
    // Teams with presets get their colours back from the preset code; the others from the theme
    if (team.presets.length) return;
    const root = document.documentElement;
    for (const suffix of ["primary", "secondary", "primary-transparent", "secondary-transparent"]) {
        root.style.removeProperty(`--${team.css}-${suffix}`);
    }
}

// ------------------------------------------------------------------ names

function abbreviationFor(name) {
    const letters = String(name || "").replace(/[^A-Za-z0-9]/g, "");
    return (letters.slice(0, 3) || "TEA").toUpperCase();
}

function setNameOnSlots(teamId, name) {
    document.querySelectorAll(`.team-name-slot-${teamId}`).forEach((el) => {
        if (el.dataset.originalText === undefined) el.dataset.originalText = el.textContent;
        if (el.parentElement?.classList.contains("car-title")) {
            const match = el.textContent.match(/^(.*?)\s+(\d+\s*-\s*#\d+)/);
            el.textContent = match ? `${name} ${match[2]}` : name;
        } else {
            el.textContent = name.toUpperCase();
        }
    });
    document.querySelectorAll(`[data-teamshow][data-teamid="${teamId}"]`).forEach((el) => {
        if (el.dataset.originalTeamshow === undefined) el.dataset.originalTeamshow = el.dataset.teamshow;
        el.dataset.teamshow = name;
    });
}

function restoreNameOnSlots(teamId) {
    document.querySelectorAll(`.team-name-slot-${teamId}`).forEach((el) => {
        if (el.dataset.originalText !== undefined) {
            el.textContent = el.dataset.originalText;
            delete el.dataset.originalText;
        }
    });
    document.querySelectorAll(`[data-teamshow][data-teamid="${teamId}"]`).forEach((el) => {
        if (el.dataset.originalTeamshow !== undefined) {
            el.dataset.teamshow = el.dataset.originalTeamshow;
            delete el.dataset.originalTeamshow;
        }
    });
}

function setCombinedName(teamId, name, abbreviation) {
    combined_dict[teamId] = name;
    abreviations_dict[teamId] = abbreviation;
    new Command("updateCombinedDict", { teamID: teamId, newName: name }).execute();
}

// ------------------------------------------------------------------ logos

function setLogoOnSlots(teamId, src) {
    document.querySelectorAll(`.team-logo-slot-${teamId}`).forEach((el) => {
        if (el.classList.contains("team-custom-logo")) {
            el.src = src;
            return;
        }
        const img = document.createElement("img");
        img.className = el.className;
        img.classList.add("team-custom-logo");
        img.src = src;
        img.alt = "";
        originalLogoElements.set(img, el);
        el.replaceWith(img);
    });
}

function restoreLogoOnSlots(teamId) {
    document.querySelectorAll(`.team-logo-slot-${teamId}.team-custom-logo`).forEach((img) => {
        const original = originalLogoElements.get(img);
        if (original) img.replaceWith(original);
    });
}

// ------------------------------------------------------------------ apply

/** Puts every team with a custom style back to its base look (call before re-running presets). */
export function clearCustomTeamStyles() {
    appliedStyles.forEach((style, teamId) => {
        const team = teamById.get(teamId);
        restoreLogoOnSlots(teamId);
        restoreNameOnSlots(teamId);
        if (team) {
            clearTeamColors(team);
            if (!team.presets.length) {
                setCombinedName(teamId, originalCombined[teamId], originalAbbreviations[teamId]);
                logos_disc[teamId] = BASE_LOGOS[team.key];
            }
        }
    });
    appliedStyles.clear();
}

/** Applies a custom style to a team. `style` = { name, primary, secondary, logo }. */
export function applyCustomTeamStyle(teamId, style) {
    const team = teamById.get(Number(teamId));
    if (!team || !style) return;
    const name = (style.name || team.label).trim();
    const applied = {
        name,
        primary: style.primary || "#ffffff",
        secondary: style.secondary || "#000000",
        logo: style.logo || null,
    };
    appliedStyles.set(team.id, applied);

    setCombinedName(team.id, name, abbreviationFor(name));
    setNameOnSlots(team.id, name);
    setTeamColors(team, applied.primary, applied.secondary);
    if (applied.logo) {
        logos_disc[team.id] = applied.logo;
        setLogoOnSlots(team.id, applied.logo);
    }
}

/** Shrinks an uploaded image (at most 256 px) so it adds little to the save. */
export function readLogoFile(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(reader.error);
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => resolve(reader.result);
            img.onload = () => {
                const scale = Math.min(1, LOGO_MAX_SIZE / Math.max(img.width, img.height));
                if (scale === 1 && String(reader.result).length < 200000) {
                    resolve(reader.result);
                    return;
                }
                const canvas = document.createElement("canvas");
                canvas.width = Math.max(1, Math.round(img.width * scale));
                canvas.height = Math.max(1, Math.round(img.height * scale));
                canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
                resolve(canvas.toDataURL("image/png"));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });
}

/** Any CSS colour (hex, rgb(), var value) as #rrggbb. */
export function toHexColor(value, fallback = "#ffffff") {
    const probe = document.createElement("span");
    probe.style.color = String(value || "").trim();
    if (!probe.style.color) return fallback;
    document.body.appendChild(probe);
    const rgb = getComputedStyle(probe).color;
    probe.remove();
    const m = rgb.match(/(\d+)\D+(\d+)\D+(\d+)/);
    if (!m) return fallback;
    return "#" + [m[1], m[2], m[3]].map((n) => Number(n).toString(16).padStart(2, "0")).join("");
}

/** The primary/secondary colours the editor currently uses for a team. */
export function currentTeamColors(teamId) {
    const team = teamById.get(Number(teamId));
    if (!team) return null;
    const css = getComputedStyle(document.documentElement);
    return {
        primary: toHexColor(css.getPropertyValue(`--${team.css}-primary`)),
        secondary: toHexColor(css.getPropertyValue(`--${team.css}-secondary`), "#000000"),
    };
}

/** Colours a preset shows with, read from the theme (used to prefill the custom colours). */
export function presetColors(team, style) {
    const css = getComputedStyle(document.documentElement);
    const key = style === team.key ? null : style;
    const primaryVar = key ? `--${key}-primary` : `--${team.css}-original`;
    const secondaryVar = key ? `--${key}-secondary` : `--${team.css}-secondary-original`;
    const primary = css.getPropertyValue(primaryVar).trim() || css.getPropertyValue(`--${team.css}-primary`).trim();
    const secondary = css.getPropertyValue(secondaryVar).trim() || css.getPropertyValue(`--${team.css}-secondary`).trim();
    return { primary: toHexColor(primary), secondary: toHexColor(secondary, "#000000") };
}

export { CUSTOM_TEAM_ID, names_configs, logos_classes_configs, abreviations_for_replacements };
