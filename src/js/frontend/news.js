import { team_dict, combined_dict, races_names, names_full, countries_data, logos_disc, lightColors, part_full_names, CUSTOM_NEWS_TYPE_META, CUSTOM_NEWS_INVESTMENT_COUNTRIES, CUSTOM_NEWS_DSQ_COMPONENTS, CUSTOM_NEWS_ENGINE_CHANGE_AREAS, CUSTOM_NEWS_ADUO_QUARTERS, CUSTOM_NEWS_IMAGE_FILES } from "./config";
import { getCustomTeamLogo } from "./teamCustomization.js";
import { Command } from "../backend/command";
import { getCircuitInfo } from "../backend/scriptUtils/newsUtils";
import newsPromptsTemaplates from "../../data/news/news_prompts_templates.json";
import turningPointsTemplates from "../../data/news/turning_points_prompts_templates.json";
import newsTitleTemplates from "../../data/news/news_titles_templates.json";
import turningPointTitleTemplates from "../../data/news/turning_points_titles_templates.json";
import { currentSeason } from "./transfers";
import { colors_dict } from "./head2head";
import { excelToDate } from "../backend/scriptUtils/eidtStatsUtils";
import { generateNews, getSaveName, confirmModal, updateRateLimitsDisplay, new_update_notifications } from "./renderer";
import { marked } from 'marked';
import TurndownService from "turndown";
import DOMPurify from "dompurify";
import bootstrap from "bootstrap/dist/js/bootstrap.bundle.min.js";
import { apiFetch } from "../platform/api.js";

const newsGrid = document.querySelector('.news-grid');
const newsModalEl = document.getElementById('newsModal');
const closeBtn = document.getElementById('closeNewsArticle');
const newsOptionsBtn = document.querySelector('.news-options');
const copyArticleBtn = document.getElementById('copyArticle');
const deleteArticleBtn = document.getElementById('deleteArticle');
const editArticleBtn = document.getElementById('editArticle');
const createCustomNewsBtn = document.getElementById('createCustomNews');
const customNewsModalEl = document.getElementById('customNewsModal');
const customNewsTypeButton = document.getElementById('customNewsTypeButton');
const customNewsTypeMenu = document.getElementById('customNewsTypeMenu');
const customNewsDateInput = document.getElementById('customNewsDateInput');
const customNewsTemplateWrap = document.getElementById('customNewsTemplateWrap');
const customNewsTemplateButton = document.getElementById('customNewsTemplateButton');
const customNewsTemplateMenu = document.getElementById('customNewsTemplateMenu');
const customNewsTemplateHelp = document.getElementById('customNewsTemplateHelp');
const customNewsTitleInput = document.getElementById('customNewsTitleInput');
const customNewsParams = document.getElementById('customNewsParams');
const customNewsError = document.getElementById('customNewsError');
const customNewsCreateBtn = document.getElementById('customNewsCreateBtn');

let interval2 = null;
let cleaning = false;

let currentModalNews = null;
let currentModalExtraContext = '';
let isEditingArticle = false;
let originalArticleHTML = '';
let editTextarea = null;
let editTitleInput = null;
let saveArticleBtn = null;
let cancelArticleBtn = null;
let originalTitleText = '';
let cachedNewsAvailable = { normal: false, turning: false };

function isPaidNewsMember() {
  return window.__USER_DATA__?.paidMember || false;
}

function canUseGenAiForNews(news) {
  if (news?.type === "turning_point_aduo") {
    return isPaidNewsMember();
  }
  return true;
}

function setAduoLockedHidden(el, hidden) {
  if (!el) return;
  if (hidden) {
    el.classList.add('d-none');
    el.dataset.aduoLocked = '1';
  } else if (el.dataset.aduoLocked === '1') {
    el.classList.remove('d-none');
    delete el.dataset.aduoLocked;
  }
}

function applyNewsModalGenAiLocks(news) {
  const lockGenAi = news?.type === "turning_point_aduo" && !canUseGenAiForNews(news);
  const regenerateButton = document.getElementById('regenerateArticle');
  const regenerateWithContextButton = document.getElementById('regenerateWithContext');
  const optionsContextContainer = document.getElementById('newsOptionsContext');

  if (lockGenAi) {
    setOptionsContextOpen(false);
  }

  setAduoLockedHidden(regenerateButton, lockGenAi);
  setAduoLockedHidden(regenerateWithContextButton, lockGenAi);
  setAduoLockedHidden(optionsContextContainer, lockGenAi);
}

const DEFAULT_NEWS_LANGUAGE = "English";
const NEWS_LANGUAGE_STORAGE_KEY = "newsLanguage";
const NEWS_LANGUAGE_OPTIONS = [
  { value: "English", label: "English" },
  { value: "Spanish", label: "Spanish" },
  { value: "Italian", label: "Italian" },
  { value: "French", label: "French" },
  { value: "German", label: "German" },
  { value: "Dutch", label: "Dutch" },
  { value: "Polish", label: "Polish" },
  { value: "Portuguese", label: "Portuguese" },
  { value: "Russian", label: "Russian" },
  { value: "Chinese", label: "Chinese" },
  { value: "Japanese", label: "Japanese" },

];


const wait = (ms) => new Promise(r => setTimeout(r, ms));
const onTransitionEnd = (el, propName, timeoutMs) =>
  new Promise(resolve => {
    let done = false;
    const handler = (e) => {
      if (!propName || e.propertyName === propName) {
        done = true;
        el.removeEventListener('transitionend', handler);
        resolve();
      }
    };
    el.addEventListener('transitionend', handler, { once: true });
    if (timeoutMs != null) {
      setTimeout(() => { if (!done) { el.removeEventListener('transitionend', handler); resolve(); } }, timeoutMs);
    }
  });

async function finishGeneralLoader() {
  const pageLoaderDiv = document.querySelector('.general-news-loader');
  if (!pageLoaderDiv) return;

  const pageProgressDiv =
    pageLoaderDiv.querySelector('.general-news-progress-div') ||
    document.querySelector('.general-news-progress-div');

  const id = pageProgressDiv?._progressIntervalId;
  if (id) {
    clearInterval(id);
    pageProgressDiv._progressIntervalId = null;
  }

  if (pageProgressDiv) {
    await new Promise(requestAnimationFrame);     // asegura estado inicial
    pageProgressDiv.style.width = '100%';
    await Promise.race([
      onTransitionEnd(pageProgressDiv, 'width', 220),
      wait(200)
    ]);
  }

  pageLoaderDiv.style.opacity = '0';
  await Promise.race([
    onTransitionEnd(pageLoaderDiv, 'opacity', 150),
    wait(100)
  ]);

  pageLoaderDiv.remove();
}

function getNewsLanguage() {
  try {
    return localStorage.getItem(NEWS_LANGUAGE_STORAGE_KEY) || DEFAULT_NEWS_LANGUAGE;
  } catch {
    return DEFAULT_NEWS_LANGUAGE;
  }
}

function replaceLanguagePlaceholder(text, language) {
  if (typeof text !== 'string') return text;
  return text.replace(/{{\s*language\s*}}/gi, language);
}

function syncNewsLanguageDropdown(selectedLanguage) {
  const menu = document.getElementById('newsLanguageMenu');
  const button = document.getElementById('newsLanguageButton');

  if (button) {
    const label = button.querySelector('span');
    if (label) {
      label.innerText = selectedLanguage;
    }
  }

  if (menu) {
    menu.querySelectorAll('.redesigned-dropdown-item').forEach(item => {
      const isSelected = item.dataset.value === selectedLanguage;
      item.querySelector('i')?.classList.toggle('unactive', !isSelected);
    });
  }
}

function setNewsLanguage(language) {
  const selected = NEWS_LANGUAGE_OPTIONS.find(opt => opt.value === language)?.value || DEFAULT_NEWS_LANGUAGE;
  try {
    localStorage.setItem(NEWS_LANGUAGE_STORAGE_KEY, selected);
  } catch {
    // Ignore storage errors and keep using the selected value in memory
  }
  syncNewsLanguageDropdown(selected);
}

function setupNewsLanguageDropdown() {
  const menu = document.getElementById('newsLanguageMenu');
  const button = document.getElementById('newsLanguageButton');
  if (!menu || !button) return;

  menu.innerHTML = '';

  NEWS_LANGUAGE_OPTIONS.forEach(({ value, label }) => {
    const item = document.createElement('a');
    item.classList.add('redesigned-dropdown-item');
    item.dataset.value = value;
    item.href = '#';
    item.innerText = label;

    const checkIcon = document.createElement('i');
    checkIcon.classList.add('bi', 'bi-check');
    item.appendChild(checkIcon);

    item.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setNewsLanguage(value);
    });

    menu.appendChild(item);
  });

  syncNewsLanguageDropdown(getNewsLanguage());
}

async function cleanupOpenedNewsItem() {
  if (cleaning) return;
  cleaning = true;

  const newsItem = document.querySelector('.news-item.opened');
  if (newsItem) {
    newsItem.classList.remove('opened');
    // Espera a que termine la transición del item (tu utilidad)
    await onTransitionEnd(newsItem, 'transform', 150);
    newsItem.classList.remove('with-transition');
  }

  cleaning = false;
}

closeBtn.addEventListener('click', async () => {
  await cleanupOpenedNewsItem();

  const modal =
    bootstrap.Modal.getInstance(newsModalEl) ||
    new bootstrap.Modal(newsModalEl);

  modal.hide();
});


newsModalEl.addEventListener('hide.bs.modal', () => {
  exitArticleEditMode();
  cleanupOpenedNewsItem();
});

function exitArticleEditMode(opts = {}) {
  const { restoreOriginal = true } = opts;
  if (!isEditingArticle) return;

  const newsArticle = document.querySelector('#newsModal .news-article');
  const modalTitle = document.querySelector('#newsModal .modal-title');

  if (newsArticle && restoreOriginal) {
    newsArticle.innerHTML = originalArticleHTML;
  }

  if (modalTitle && restoreOriginal) {
    modalTitle.innerHTML = originalTitleText;
  }

  if (saveArticleBtn) saveArticleBtn.remove();
  if (cancelArticleBtn) cancelArticleBtn.remove();

  closeBtn?.classList.remove('d-none');

  isEditingArticle = false;
  originalArticleHTML = '';
  editTextarea = null;
  editTitleInput = null;
  saveArticleBtn = null;
  cancelArticleBtn = null;
  originalTitleText = '';
}

function hashStr(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

const BUCKET_TURNING = 5;
const BUCKET_NORMAL = 7;

async function openContextModal(articleTitle = '') {
  const modalEl = document.getElementById('newsContextModal');
  if (!modalEl) return { confirmed: false, context: '' };

  const bsModal =
    bootstrap.Modal.getInstance(modalEl) ||
    new bootstrap.Modal(modalEl, { keyboard: false });

  const modalTitle = modalEl.querySelector('.modal-title');
  const textarea = modalEl.querySelector('.news-context-textarea');
  const confirmBtn = modalEl.querySelector('.context-confirm');
  const cancelBtn = modalEl.querySelector('.context-cancel');

  if (modalTitle) {
    modalTitle.textContent = articleTitle
      ? `Add context for "${articleTitle}"`
      : "Add context for this article";
  }

  if (textarea) {
    textarea.value = '';
  }

  return new Promise((resolve) => {
    let clicked = false;
    const controller = new AbortController();
    const { signal } = controller;

    confirmBtn?.addEventListener('click', () => {
      clicked = true;
      resolve({ confirmed: true, context: textarea?.value?.trim() || '' });
      bsModal.hide();
    }, { once: true, signal });

    cancelBtn?.addEventListener('click', () => {
      clicked = true;
      resolve({ confirmed: false, context: '' });
      bsModal.hide();
    }, { once: true, signal });

    modalEl.addEventListener('hidden.bs.modal', () => {
      if (!clicked) resolve({ confirmed: false, context: '' });
      controller.abort();
    }, { once: true });

    modalEl.addEventListener('shown.bs.modal', () => {
      textarea?.focus();
    }, { once: true });

    bsModal.show();
  });
}

function setOptionsContextOpen(isOpen) {
  const container = document.getElementById('newsOptionsContext');
  if (!container) return;

  container.classList.toggle('open', isOpen);
  container.setAttribute('aria-hidden', isOpen ? 'false' : 'true');

  if (isOpen) {
    setTimeout(() => {
      const textarea = document.getElementById('newsOptionsContextTextarea');
      textarea?.focus();
    }, 0);
  }
}

async function openNewsModalFlow(news, newsItem, newsList, opts = {}) {
  const { extraContext = '' } = opts;
  exitArticleEditMode();
  currentModalNews = news;
  currentModalExtraContext = extraContext;
  newsItem?.classList.add('with-transition', 'opened');
  applyNewsModalGenAiLocks(news);

  const newsModal = new bootstrap.Modal(document.getElementById('newsModal'), {
    keyboard: false
  });

  if (!news.text) {
    newsOptionsBtn.classList.add('d-none');
  }
  else {
    newsOptionsBtn.classList.remove('d-none');
  }

  newsModal._element.setAttribute("data-article-id", news.id || '');

  newsOptionsBtn?.classList.remove('active');
  setOptionsContextOpen(false);

  const optionsContextTextarea = document.getElementById('newsOptionsContextTextarea');
  if (optionsContextTextarea) {
    optionsContextTextarea.value = currentModalExtraContext || '';
  }

  newsModal.show();
  const modalTitle = document.querySelector('#newsModal .modal-title');
  modalTitle.textContent = news.title;

  const newsArticle = document.querySelector('#newsModal .news-article');
  newsArticle.innerHTML = '';

  const dateSpan = document.querySelector('#newsModal .news-article-date .dateSpan');
  const date = excelToDate(news.date);

  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  dateSpan.textContent = `${day}/${month}/${year}`;

  const image = document.querySelector('#newsModal .news-image-background');

  (async () => {
    const url = news.image;
    const exists = await imageExists(url);

    if (exists) {
      image.classList.remove('d-none');
      image.src = news.image;
    } else {
      image.classList.add('d-none');
    }
  })();

  await generateAndRenderArticle(news, newsList, "Generating", false, undefined, extraContext);

  const optionsContextCancelButton = document.getElementById('newsOptionsContextCancel');
  if (optionsContextCancelButton) {
    optionsContextCancelButton.replaceWith(optionsContextCancelButton.cloneNode(true));
    const newOptionsContextCancelButton = document.getElementById('newsOptionsContextCancel');

    newOptionsContextCancelButton.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (optionsContextTextarea) optionsContextTextarea.value = currentModalExtraContext || '';
      setOptionsContextOpen(false);
    });
  }

  const optionsContextRegenerateButton = document.getElementById('newsOptionsContextRegenerate');
  if (optionsContextRegenerateButton) {
    optionsContextRegenerateButton.replaceWith(optionsContextRegenerateButton.cloneNode(true));
    const newOptionsContextRegenerateButton = document.getElementById('newsOptionsContextRegenerate');

    newOptionsContextRegenerateButton.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();
      currentModalExtraContext = optionsContextTextarea?.value?.trim() || '';
      setOptionsContextOpen(false);
      newsOptionsBtn?.classList.remove('active');
      await generateAndRenderArticle(news, newsList, "Regenerating", true, undefined, currentModalExtraContext);
    });
  }

  const regenerateButton = document.getElementById('regenerateArticle');
  if (regenerateButton) {
    regenerateButton.replaceWith(regenerateButton.cloneNode(true));
    const newRegenerateButton = document.getElementById('regenerateArticle');

    newRegenerateButton.addEventListener('click', async () => {
      await generateAndRenderArticle(news, newsList, "Regenerating", true, undefined, currentModalExtraContext);
    });
  }

  const regenerateWithContextButton = document.getElementById('regenerateWithContext');
  if (regenerateWithContextButton) {
    regenerateWithContextButton.replaceWith(regenerateWithContextButton.cloneNode(true));
    const newRegenerateWithContextButton = document.getElementById('regenerateWithContext');

    newRegenerateWithContextButton.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (optionsContextTextarea) {
        optionsContextTextarea.value = currentModalExtraContext || '';
      }
      const container = document.getElementById('newsOptionsContext');
      const isOpen = !!container?.classList.contains('open');
      setOptionsContextOpen(!isOpen);
    });
  }
}

function addReadButtonListener(readButton, newsItem, news, newsList) {
  readButton.addEventListener('click', async () => {
    await openNewsModalFlow(news, newsItem, newsList);
  });
}

async function generateAndRenderArticle(news, newsList, label = "Generating", force = false, model, extraContext = '') {
  exitArticleEditMode();
  const newsArticle = document.querySelector('#newsModal .news-article');
  newsArticle.innerHTML = '';

  const loaderDiv = document.createElement('div');
  loaderDiv.classList.add('loader-div');

  const loadingSpan = document.createElement('span');
  loadingSpan.textContent = label;

  const loadingDots = document.createElement('span');
  loadingDots.textContent = ".";
  loadingDots.classList.add('loading-dots');
  loadingSpan.appendChild(loadingDots);

  const dotsInterval = setInterval(() => {
    loadingDots.textContent = loadingDots.textContent.length >= 3 ? "." : loadingDots.textContent + ".";
  }, 500);

  const progressBar = document.createElement('div');
  progressBar.classList.add('ai-progress-bar');
  const progressDiv = document.createElement('div');
  progressDiv.classList.add('progress-div');

  progressBar.appendChild(progressDiv);
  loaderDiv.appendChild(loadingSpan);
  loaderDiv.appendChild(progressBar);
  newsArticle.appendChild(loaderDiv);

  let progress = 0;
  const interval = setInterval(() => {
    progress += 2;
    if (progressDiv) progressDiv.style.width = progress + '%';
    if (progress >= 20) clearInterval(interval);
  }, 150);

  try {
    const articleText = await manageRead(news, newsList, progressDiv, interval, { force, extraContext });

    clearInterval(interval);
    clearInterval(dotsInterval);
    progressDiv.style.width = '100%';

    setTimeout(() => {
      loaderDiv.style.opacity = '0';
      newsArticle.style.opacity = '0';
      setTimeout(() => {
        loaderDiv.remove();
        const rawHtml = marked.parse(articleText);
        const cleanHtml = DOMPurify.sanitize(rawHtml);
        newsArticle.innerHTML = cleanHtml;
        newsArticle.style.opacity = '1';
        newsOptionsBtn.classList.remove('d-none');
      }, 150);
    }, 200);
  } catch (err) {
    console.error("Error generating article:", err);

    clearInterval(interval);
    clearInterval(dotsInterval);

    loaderDiv.remove();

    const errorDiv = document.createElement('div');
    errorDiv.classList.add('news-error', 'model-error');

    if (err.status === 429) {
      errorDiv.innerText = "Daily limit reached. Tomorrow you'll be able to generate more articles.";
      newsArticle.appendChild(errorDiv);
    } else {
      errorDiv.innerText = "Error generating article. Please try again.";
      newsArticle.appendChild(errorDiv);
    }
  }
}

function manageTurningPointButtons(news, newsList, maxDate, newsBody, readbuttonContainer, newsAvailable) {
  let approveButton, randomButton, cancelButton;
  const isAduoTurningPoint = news.type === "turning_point_aduo";
  const isFreeTier = !window.__USER_DATA__?.paidMember
  if (isFreeTier && news.hiddenByAvailability && !isAduoTurningPoint) {
    return;
  }


  if (news.turning_point_type === "original") {
    const tpDiv = document.createElement('div');
    tpDiv.classList.add('turning-point-div');

    cancelButton = document.createElement('div');
    cancelButton.classList.add('cancel-tp', 'tp-button');
    const cancelIcon = document.createElement('i');
    cancelIcon.classList.add('bi', 'bi-x', 'tp-icon');
    cancelButton.appendChild(cancelIcon);
    tpDiv.appendChild(cancelButton);

    cancelButton.addEventListener('click', async () => {
      randomButton.remove();
      approveButton.remove();
      cancelButton.classList.add('tp-button-selected');

      const resultSpan = document.createElement('span');
      resultSpan.classList.add('tp-result-span');
      resultSpan.innerText = "Cancelled";
      cancelButton.innerHTML = '';
      cancelButton.appendChild(resultSpan);

      cancelButton.replaceWith(cancelButton.cloneNode(true));

      const command = new Command("cancelTurningPoint", {
        turningPointData: news.data,
        type: news.type,
        maxDate: maxDate,
        id: news.id
      });
      let newResp = await command.promiseExecute();
      place_turning_outcome(newResp.content, newsList);
    });

    randomButton = document.createElement('div');
    randomButton.classList.add('random-tp', 'tp-button');
    const randomIcon = document.createElement('i');
    randomIcon.classList.add('bi', 'bi-shuffle', 'tp-icon');
    randomButton.appendChild(randomIcon);
    tpDiv.appendChild(randomButton);

    approveButton = document.createElement('div');
    approveButton.classList.add('approve-tp', 'tp-button');
    const approveIcon = document.createElement('i');
    approveIcon.classList.add('bi', 'bi-check', 'tp-icon');
    approveButton.appendChild(approveIcon);
    tpDiv.appendChild(approveButton);
    let nonReadable = false;

    approveButton.addEventListener('click', async () => {
      //has the news text
      if (!news.text || news.text.length === 0) {
        const ok = await confirmModal({
          title: "Approve Turning Point",
          body: "Are you sure you want to approve this turning point? If you approve it before reading the article, it will not be able to generate the article further down the line.",
          confirmText: "Approve",
          cancelText: "Cancel"
        });

        if (!ok) return;
        else {
          const readButton = newsBody.querySelector('.read-button-container .read-button');
          readButton.remove();
          nonReadable = true;
        }
      }

      //remove the other 2 buttons
      randomButton.remove();
      cancelButton.remove();
      approveButton.classList.add('tp-button-selected');
      //remove the icon and add text "Approved"
      const resultSpan = document.createElement('span');
      resultSpan.classList.add('tp-result-span');
      resultSpan.innerText = "Approved";
      approveButton.innerHTML = '';
      approveButton.appendChild(resultSpan);

      //remove the eventListener
      approveButton.replaceWith(approveButton.cloneNode(true));

      const command = new Command("approveTurningPoint", {
        turningPointData: news.data,
        type: news.type,
        maxDate: maxDate,
        id: news.id,
        nonReadable: nonReadable === true
      });

      const newResp = await command.promiseExecute();
      place_turning_outcome(newResp.content, newsList);

      if (news.type === "turning_point_transfer" || news.type === "turning_point_injury" ||
        news.type === "turning_point_young_drivers" || news.type === "turning_point_player_child") {
        const commandDrivers = new Command("driversRefresh", {});
        commandDrivers.execute();
      }
      else if (news.type === "turning_point_technical_directive") {
        const commandTechDir = new Command("performanceRefresh", {});
        commandTechDir.execute();
      }
      else if (news.type === "turning_point_race_substitution") {
        const commandYear = new Command("yearSelected", {
          year: news.data.season,
          isCurrentYear: true
        });
        commandYear.execute();

        const commandCalendar = new Command("calendarRefresh", {});
        commandCalendar.execute();
      }
      else if (news.type === "turning_point_engine_regulation") {
        const commandEngines = new Command("enginesRefresh", {});
        commandEngines.execute();
      }
      else if (news.type === "turning_point_preseason_engine_switch") {
        const commandEngines = new Command("enginesRefresh", {});
        commandEngines.execute();
        const commandPerformance = new Command("performanceRefresh", {});
        commandPerformance.execute();
      }
      else if (news.type === "turning_point_aduo") {
        const commandEngines = new Command("enginesRefresh", {});
        commandEngines.execute();
        const commandPerformance = new Command("performanceRefresh", {});
        commandPerformance.execute();
      }
    });



    randomButton.addEventListener('click', () => {
      // Evita dobles clics
      randomButton.classList.add('tp-button-selected');
      const span = document.createElement('span');
      span.classList.add('tp-result-span');
      span.innerText = 'Deciding...';
      randomButton.innerHTML = '';
      randomButton.appendChild(span);
      randomButton.style.pointerEvents = 'none';

      // 50-50
      const approve = Math.random() < 0.5;

      if (approve && approveButton?.isConnected) {
        approveButton.click();
      } else if (cancelButton?.isConnected) {
        cancelButton.click();
      } else if (approveButton) {
        approveButton.click();
      }
    });

    readbuttonContainer.appendChild(tpDiv);
  }
  else if (news.turning_point_type === "approved") {
    const tpDiv = document.createElement('div');
    tpDiv.classList.add('turning-point-div');
    const approvedButton = document.createElement('div');
    approvedButton.classList.add('approve-tp', 'tp-button', 'tp-button-selected');
    const approvedSpan = document.createElement('span');
    approvedSpan.classList.add('tp-result-span');
    approvedSpan.innerText = "Approved";
    approvedButton.appendChild(approvedSpan);
    tpDiv.appendChild(approvedButton);
    readbuttonContainer.appendChild(tpDiv);
  }
  else if (news.turning_point_type === "cancelled") {
    const tpDiv = document.createElement('div');
    tpDiv.classList.add('turning-point-div');
    const cancelledButton = document.createElement('div');
    cancelledButton.classList.add('cancel-tp', 'tp-button', 'tp-button-selected');
    const cancelledSpan = document.createElement('span');
    cancelledSpan.classList.add('tp-result-span');
    cancelledSpan.innerText = "Cancelled";
    cancelledButton.appendChild(cancelledSpan);
    tpDiv.appendChild(cancelledButton);
    readbuttonContainer.appendChild(tpDiv);
  }


  if (!newsAvailable.turning && !isAduoTurningPoint) {
    const showInsiderModal = async () => {
      await confirmModal({
        title: "Insider News Unavailable",
        body: "Insider news are currently unavailable. To unlock insider news and be able to decide the outcome of turning points, please consider subscribing to the INSIDER tier on our Patreon page.",
        confirmText: "Okay"
      });
    };

    const swap = (btn) => {
      if (!btn) return null;
      const clone = btn.cloneNode(true); // clona (sin listeners)
      btn.replaceWith(clone);            // mete el clon en el DOM
      clone.addEventListener('click', showInsiderModal); // añade el nuevo listener
      return clone;                       // devuelve la nueva referencia
    };

    // ¡OJO!: usa let para poder reasignar
    approveButton = swap(approveButton);
    randomButton = swap(randomButton);
    cancelButton = swap(cancelButton);
  }
}

function createNewsItemElement(news, index, newsAvailable, newsList, maxDate, isCurrentSeason = true) {
  const isTurning =
    news.turning_point_type === 'original' ||
    news.turning_point_type === 'approved' ||
    news.turning_point_type === 'cancelled';
  const isAduoTurningPoint = news.type === "turning_point_aduo";
  const newsItem = document.createElement('div');
  newsItem.classList.add('news-item', 'fade-in');
  newsItem.setAttribute('style', '--order: ' + (index + 1));

  if (news.hiddenByAvailability) {
    newsItem.dataset.hiddenReason = news.hiddenReason || 'none';
    newsItem.classList.add('hidden-by-availability'); // para que lo estilices si quieres
  }

  const newsBody = document.createElement('div');
  newsBody.classList.add('news-body');
  const titleAndArticle = document.createElement('div');
  titleAndArticle.classList.add('title-and-article');

  const newsTitle = document.createElement('span');
  newsTitle.classList.add('news-title', 'bold-font');
  newsTitle.textContent = news.title;

  const imageContainer = document.createElement('div');
  imageContainer.classList.add('news-image-container');

  const readbuttonContainer = document.createElement('div');
  readbuttonContainer.classList.add('read-button-container');

  const readActions = document.createElement('div');
  readActions.classList.add('read-actions');

  const contextButton = document.createElement('div');
  contextButton.classList.add('context-read-button');
  contextButton.setAttribute('title', 'Add context');
  const contextIcon = document.createElement('i');
  contextIcon.classList.add('bi', 'bi-chat-text');
  contextButton.appendChild(contextIcon);

  const readButton = document.createElement('div');
  readButton.classList.add('read-button');
  const readButtonSpan = document.createElement('span');
  readButtonSpan.innerText = "Read";
  readButton.appendChild(readButtonSpan);

  manage_overlay(imageContainer, news.overlay, news.data, news.image);

  const image = document.createElement('img');
  image.classList.add('news-image');
  image.setAttribute('data-src', news.image);
  image.src = news.image;
  image.setAttribute('loading', 'lazy');

  imageContainer.appendChild(image);


  if (news.hiddenByAvailability) {
    const blockedDiv = document.createElement('div');
    blockedDiv.classList.add('no-image-by-availability');
    const lockIcon = document.createElement('i');
    lockIcon.classList.add('bi', 'bi-lock', 'no-image-lock-icon');
    const infoSpan = document.createElement('span');
    infoSpan.classList.add('no-image-info');
    blockedDiv.appendChild(lockIcon);
    blockedDiv.appendChild(infoSpan);
    newsTitle.classList.add('disabled-title');
    const secondLockIcon = document.createElement('i');
    secondLockIcon.classList.add('bi', 'bi-lock-fill', 'disabled-title-lock-icon');
    titleAndArticle.prepend(secondLockIcon);
    newsTitle.textContent = "Backer-only content";
    imageContainer.appendChild(blockedDiv);
    if (news.turning_point_type === undefined) {
      infoSpan.innerHTML = "Subscribe to the <span class='bold-font'>BACKER</span> tier to unlock and read all news articles!";
      newsTitle.textContent = "Backer-only content";
    }
    else {
      infoSpan.innerHTML = "Subscribe to the <span class='bold-font'>INSIDER</span> tier to read and <span class='bold-font'>DECIDE</span> the outcome of turning points!";
      newsTitle.textContent = "Insider-only content";
    }

    const patreonButton = document.createElement('a');
    patreonButton.classList.add('patreon-button');
    patreonButton.href = "https://www.patreon.com/cw/f1dbeditor/membership";
    //open in a new window
    patreonButton.target = "_blank";
    const patreonIcon = document.createElement('div');
    patreonIcon.classList.add('patreon-button-logo');
    const patreonSpan = document.createElement('span');
    patreonSpan.classList.add('patreon-button-text');
    patreonSpan.textContent = "Support us on Patreon";
    patreonButton.appendChild(patreonIcon);
    patreonButton.appendChild(patreonSpan);
    blockedDiv.appendChild(patreonButton);
  }


  addReadButtonListener(readButton, newsItem, news, newsList);
  contextButton.addEventListener('click', async () => {
    const result = await openContextModal(news.title);
    if (!result.confirmed) return;
    await openNewsModalFlow(news, newsItem, newsList, { extraContext: result.context });
  });

  newsItem.appendChild(imageContainer);
  titleAndArticle.appendChild(newsTitle);
  newsBody.appendChild(titleAndArticle);

  manageTurningPointButtons(news, newsList, maxDate, newsBody, readbuttonContainer, newsAvailable);


  newsBody.appendChild(readbuttonContainer);

  if (!news.nonReadable || news.nonReadable === false) { //first check - if the news is readable
    const canUserRead =
      (!isTurning && window.__USER_DATA__?.paidMember === true) ||
      (isTurning && (window.__USER_DATA__?.tierNumber >= 2 || isAduoTurningPoint));

    if (canUserRead) {
      if (canUseGenAiForNews(news)) {
        readActions.appendChild(contextButton);
      }
      readActions.appendChild(readButton);
      readbuttonContainer.appendChild(readActions);
    }

  }

  //if news has .isCurrentSeason and its false, remove read button and turning point buttons
  if (isCurrentSeason === false && (news.text === undefined || news.text === null)) {
    readButton.remove();
    contextButton.remove();
    const tpDiv = readbuttonContainer.querySelector('.turning-point-div');
    if (tpDiv) tpDiv.remove();
  }


  newsItem.appendChild(newsBody);

  if (news.type === "race_result" || news.type === "quali_result") {
    newsItem.dataset.type = news.type;
  }
  else if (news.type === "fake_transfer" || news.type === "big_transfer" || news.type === "contract_renewal" || news.type === "silly_season_rumors") {
    newsItem.dataset.type = "driver_transfers";
  }
  else if (news.type === "massive_exit" || news.type === "massive_signing") {
    newsItem.dataset.type = "driver_transfers";
  }
  else if (news.type === "potential_champion" || news.type === "world_champion" || news.type === "season_review" || news.type === "team_comparison" || news.type === "driver_comparison") {
    newsItem.dataset.type = "others";
  }
  else if (news.type.includes("turning_point")) {
    newsItem.dataset.type = "turning_points";
  }
  return newsItem;
}

function computeStableKey(n) {
  if (n.id != null && n.id !== "") return String(n.id);
  return "h:" + hashStr(`${n.title}|${n.date}`);
}



export async function place_news(newsAndTurningPoints, newsAvailable) {
  let newsList = newsAndTurningPoints.newsList;
  let turningPointState = newsAndTurningPoints.turningPointState;
  let isCurrentSeason = newsAndTurningPoints.isCurrentSeason;
  await finishGeneralLoader();

  let maxDate;
  newsGrid.innerHTML = '';

  for (let i = 0; i < newsList.length; i++) {
    const news = newsList[i];

    // clave estable
    news.stableKey = news.stableKey ?? computeStableKey(news);

    const isTurning = (
      news.turning_point_type === 'original' ||
      news.turning_point_type === 'approved' ||
      news.turning_point_type === 'cancelled'
    );
    const isAduoTurningPoint = news.type === "turning_point_aduo";

    const h = hashStr(news.stableKey);
    const isFreeTier = !window.__USER_DATA__?.paidMember && !newsAvailable.normal && !newsAvailable.turning;
    if (isFreeTier) {
      news.hiddenByAvailability = !isAduoTurningPoint;
      news.hiddenReason = news.hiddenByAvailability ? (isTurning ? 'turning' : 'normal') : null;
    } else {
      if (!newsAvailable.turning && isTurning) {
        news.hiddenByAvailability = (h % BUCKET_TURNING) !== 0;
        news.hiddenReason = news.hiddenByAvailability ? 'turning' : null;
      } else if (!newsAvailable.normal && !isTurning) {
        news.hiddenByAvailability = (h % BUCKET_NORMAL) !== 0;
        news.hiddenReason = news.hiddenByAvailability ? 'normal' : null;
      } else {
        news.hiddenByAvailability = false;
        news.hiddenReason = null;
      }
    }


    if (!maxDate || news.date > maxDate) maxDate = news.date;

    const newsItem = createNewsItemElement(news, i, newsAvailable, newsList, maxDate, isCurrentSeason);
    newsGrid.appendChild(newsItem);
    setTimeout(() => {
      newsItem.classList.remove('fade-in');
      newsItem.style.removeProperty('--order');
      newsItem.style.opacity = '1';
    }, 1500);
  }

  if (!isCurrentSeason && isCurrentSeason !== undefined) { //if it's undefined it should go to else
    document.querySelector("#reloadNews").classList.add("d-none");
    document.querySelector("#regenerateArticle").classList.add("d-none");
    document.querySelector("#createCustomNews")?.classList.add("d-none");
  }
  else {
    document.querySelector("#reloadNews").classList.remove("d-none");
    document.querySelector("#regenerateArticle").classList.remove("d-none");
    document.querySelector("#createCustomNews")?.classList.remove("d-none");
  }
}

export async function place_turning_outcome(turningPointResponse, newsList) {
  if (!turningPointResponse) return;
  let saveName = getSaveName();
  saveName = saveName.split('.')[0];

  const newsItem = document.createElement('div');
  newsItem.classList.add('news-item', 'fade-in');

  const newsBody = document.createElement('div');
  newsBody.classList.add('news-body');
  const titleAndArticle = document.createElement('div');
  titleAndArticle.classList.add('title-and-article');
  const newsTitle = document.createElement('span');
  newsTitle.classList.add('news-title', 'bold-font');
  newsTitle.textContent = turningPointResponse.title;

  const imageContainer = document.createElement('div');
  imageContainer.classList.add('news-image-container');

  manage_overlay(imageContainer, turningPointResponse.overlay, turningPointResponse.data, turningPointResponse.image);

  const image = document.createElement('img');
  image.classList.add('news-image');
  image.setAttribute('data-src', turningPointResponse.image);
  image.src = turningPointResponse.image;
  image.setAttribute("loading", "lazy");

  const readbuttonContainer = document.createElement('div');
  readbuttonContainer.classList.add('read-button-container');

  const readActions = document.createElement('div');
  readActions.classList.add('read-actions');

  const contextButton = document.createElement('div');
  contextButton.classList.add('context-read-button');
  contextButton.setAttribute('title', 'Add context');
  const contextIcon = document.createElement('i');
  contextIcon.classList.add('bi', 'bi-chat-text');
  contextButton.appendChild(contextIcon);

  const readButton = document.createElement('div');
  readButton.classList.add('read-button');
  const readButtonSpan = document.createElement('span');
  readButtonSpan.innerText = "Read";
  readButton.appendChild(readButtonSpan);

  readButton.addEventListener('click', async () => {
    await openNewsModalFlow(turningPointResponse, newsItem, newsList);
  });

  contextButton.addEventListener('click', async () => {
    const result = await openContextModal(turningPointResponse.title);
    if (!result.confirmed) return;
    await openNewsModalFlow(turningPointResponse, newsItem, newsList, { extraContext: result.context });
  });

  imageContainer.appendChild(image);
  newsItem.appendChild(imageContainer);
  titleAndArticle.appendChild(newsTitle);
  newsBody.appendChild(titleAndArticle);
  readActions.appendChild(contextButton);
  readActions.appendChild(readButton);
  readbuttonContainer.appendChild(readActions);
  newsBody.appendChild(readbuttonContainer);
  newsItem.appendChild(newsBody);


  //append it at the start of the news grid
  prependAnimated(newsGrid, newsItem, 250, 'cubic-bezier(.2,.8,.2,1)');
}

async function imageExists(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok;
  } catch (err) {
    return false;
  }
}

function prependAnimated(container, newEl, duration = 250, easing = 'ease') {
  // 1) Hijos actuales y posiciones BEFORE
  const oldChildren = Array.from(container.children);
  const before = new Map();
  oldChildren.forEach(el => before.set(el, el.getBoundingClientRect()));

  // 2) Inserta el nuevo al principio (todavía sin transición)
  container.insertBefore(newEl, container.firstChild);

  // 3) Forzamos reflow tras el insert (importante)
  //    Leer una propiedad de layout obliga al navegador a calcular posiciones.
  //    offsetHeight / getBoundingClientRect / getComputedStyle valen.
  void container.offsetHeight;

  // 4) Posiciones AFTER de los elementos que ya estaban
  const after = new Map();
  oldChildren.forEach(el => after.set(el, el.getBoundingClientRect()));

  // 5) Preparar el NUEVO para entrar desde arriba (sin transición aún)
  const newRect = newEl.getBoundingClientRect();
  newEl.style.willChange = 'transform, opacity';
  newEl.style.transform = `translateY(-${newRect.height}px)`;
  newEl.style.opacity = '0';

  // 6) Preparar los ANTIGUOS con el delta (sin transición aún)
  oldChildren.forEach(el => {
    const a = after.get(el);
    const b = before.get(el);
    if (!a || !b) return;
    const dx = b.left - a.left;
    const dy = b.top - a.top;
    if (dx === 0 && dy === 0) return;
    el.style.willChange = 'transform';
    el.style.transform = `translate(${dx}px, ${dy}px)`;
  });

  // 7) Forzamos reflow otra vez para “congelar” los transforms iniciales
  void container.offsetHeight;

  // 8) Activamos transición y “soltamos” a 0 para que animen
  newEl.style.transition = `transform ${duration}ms ${easing}, opacity ${duration}ms ${easing}`;
  oldChildren.forEach(el => {
    el.style.transition = `transform ${duration}ms ${easing}`;
  });

  // Usar rAF ayuda a que el navegador separe bien los pasos
  requestAnimationFrame(() => {
    newEl.style.transform = 'translate(0, 0)';
    newEl.style.opacity = '1';
    oldChildren.forEach(el => {
      el.style.transform = 'translate(0, 0)';
    });
  });

  // 9) Limpieza al terminar
  const clean = (el, prop) => (e) => {
    if (e.propertyName !== prop) return;
    el.style.transition = '';
    el.style.transform = '';
    el.style.willChange = '';
    if (el === newEl) el.style.opacity = '';
    el.removeEventListener('transitionend', cleanupFns.get(el));
    cleanupFns.delete(el);
  };
  const cleanupFns = new Map();
  oldChildren.forEach(el => {
    const fn = clean(el, 'transform');
    cleanupFns.set(el, fn);
    el.addEventListener('transitionend', fn);
  });
  const newFn = clean(newEl, 'opacity');
  cleanupFns.set(newEl, newFn);
  newEl.addEventListener('transitionend', newFn);
}

async function getTurningPointEvents(date) {
  const command = new Command("getNews", {});
  let resp = await command.promiseExecute();
  let news = resp.content;

  const newsWithId = Object.entries(news).map(([id, n]) => ({ id, ...n }));
  const turningPointsOutcomes = newsWithId.filter(n => n.id.startsWith('turning_point_outcome_') || n.id.includes('_world_champion'));

  const events = [];

  if (turningPointsOutcomes.length > 0) {
    turningPointsOutcomes.forEach(tp => {
      const turningDate = tp.date;
      if ((tp.turning_point_type === "positive" || tp.id.includes('_world_champion')) && Number(turningDate) <= Number(date)) {
        if (tp.id.includes("investment")) {
          events.push({
            type: "investment",
            country: tp.data.country,
            amount: tp.data.investmentAmount,
            team: tp.data.teamName,
            share: tp.data.investmentShare
          });
        }
        else if (tp.id.includes("technical_directive")) {
          events.push({
            type: "technical_directive",
            component: tp.data.component,
            reason: tp.data.reason
          });
        }
        else if (tp.id.includes("dsq")) {
          events.push({
            type: "disqualification",
            country: tp.data.country,
            team: tp.data.team,
            component: tp.data.component
          });
        }
        else if (tp.id.includes("substitution")) {
          events.push({
            type: "race_substitution",
            original: tp.data.originalCountry,
            reason: tp.data.reason,
            substitute: tp.data.substituteCountry
          });
        }
        else if (tp.id.includes("transfer")) {
          events.push({
            type: "driver_transfer",
            driverOut: tp.data.driver_out?.name,
            team: tp.data.team,
            driverIn: tp.data.driver_in?.name
          });
        }
        else if (tp.id.includes("injury")) {
          events.push({
            type: "driver_injury",
            driver: tp.data.driver_affected?.name,
            condition: tp.data.condition?.condition,
            reason: tp.data.condition?.reason,
            racesMissed: tp.data.condition?.races_affected?.length || 1,
            replacement: tp.data.reserve_driver?.name
          });
        }
        else if (tp.id.includes("_world_champion")) {
          events.push({
            type: "world_champion_crowned",
            driver: tp.data.driver_name,
            team: combined_dict[tp.data.driver_team_id],
            season: tp.data.season_year,
            race: tp.data.adjective
          });
        }
      }
    });
  }
  return events;
}



function buildContextData(data, config = {}) {
  const {
    driverStandings,
    teamStandings,
    driversResults,
    racesNames,
    champions,
    driverQualiResults,
    enrichedAllTime
  } = data;
  const { timing = '', teamId = null, teamName = '', seasonYear = '' } = config;

  const contextData = {
    timing,
    seasonYear
  };

  if (driverStandings) {
    contextData.driverStandings = driverStandings.map((d, i) => ({
      position: i + 1,
      name: d.name,
      team: combined_dict[d.teamId],
      points: d.points,
      gapToLeader: d.gapToLeader || 0
    }));
  }

  if (teamStandings) {
    contextData.teamStandings = teamStandings.map((t, i) => ({
      position: i + 1,
      name: combined_dict[t.teamId] || `Team ${t.teamId}`,
      points: t.points
    }));
  }

  if (racesNames && racesNames.length > 0) {
    contextData.previousRaces = racesNames;
  }

  if (driversResults) {
    let resultsToProcess = driversResults;
    if (teamId) {
      resultsToProcess = driversResults.filter(d => d.teamId === teamId);
    }
    contextData.driverRaceResults = resultsToProcess.map(d => ({
      name: d.name,
      wins: d.nWins,
      podiums: d.nPodiums,
      pointsFinishes: d.nPointsFinishes,
      resultsHistory: d.resultsString
    }));
  }

  if (driverQualiResults) {
    let resultsToProcess = driverQualiResults;
    if (teamId) {
      resultsToProcess = driverQualiResults.filter(d => d.teamId === teamId);
    }
    contextData.driverQualiResults = resultsToProcess.map(d => ({
      name: d.name,
      wins: d.nWins,
      podiums: d.nPodiums,
      pointsFinishes: d.nPointsFinishes,
      resultsHistory: d.resultsString
    }));
  }

  if (champions) {
    contextData.championsHistory = Object.values(
      champions.reduce((acc, { season, pos, name, points }) => {
        if (!acc[season]) acc[season] = { season, drivers: [] };
        acc[season].drivers.push({ position: pos, name, points });
        return acc;
      }, {})
    ).sort((a, b) => b.season - a.season);
  }

  if (enrichedAllTime && enrichedAllTime.length > 0) {
    let list = enrichedAllTime;
    if (teamId && 'teamId' in (list[0] || {})) {
      list = list.filter(d => d.teamId === teamId);
    }
    contextData.driverCareerStats = list.map(d => ({
      name: d.name || `Driver ${d.id}`,
      championships: d.totalChampionshipWins ?? 0,
      wins: d.totalWins ?? 0,
      podiums: d.totalPodiums ?? 0,
      starts: d.totalStarts ?? 0,
      isRookie: Number(seasonYear) === Number(d.firstRace.season)
    }));
  }

  return contextData;
}

function buildContextualPrompt(data, config = {}) {
  const {
    driverStandings,
    teamStandings,
    driversResults,
    racesNames,
    champions,
    driverQualiResults,
    enrichedAllTime,
    driverRaceResults
  } = data;
  const { timing = '', teamId = null, teamName = '', seasonYear = '' } = config;

  let prompt = '';

  if (driverStandings) {
    const driversChamp = driverStandings
      .map((d, i) => `${i + 1}. ${d.name} (${combined_dict[d.teamId]}) — ${d.points} pts (${d.gapToLeader ? `+${d.gapToLeader} pts to leader` : ''})`)
      .join("\n");
    prompt += `\n\nCurrent Drivers' Championship standings ${timing}:\n${driversChamp}`;
  }

  if (teamStandings) {
    const teamsChamp = teamStandings
      .map((t, i) => {
        const name = combined_dict[t.teamId] || `Team ${t.teamId}`;
        return `${i + 1}. ${name} — ${t.points} pts`;
      })
      .join("\n");
    prompt += `\n\nCurrent Constructors' Championship standings ${timing}:\n${teamsChamp}`;
  }

  if (racesNames && racesNames.length > 0) {
    let previousRaces = racesNames.join(', ');
    prompt += `\n\nThe races that have already taken place before this one in ${seasonYear} are: ${previousRaces}\n`;
  }

  if (driversResults) {
    let resultsToProcess = driversResults;
    if (teamId) {
      resultsToProcess = driversResults.filter(d => d.teamId === teamId);
    }

    const previousResults = resultsToProcess.map((d) => {
      const details = [
        d.nWins > 0 ? `${d.nWins} wins` : '',
        d.nPodiums > 0 ? `${d.nPodiums} podiums` : '',
        (d.nWins === 0 && d.nPodiums === 0 && d.nPointsFinishes > 0) ? `${d.nPointsFinishes} points finishes` : ''
      ].filter(Boolean).join(', ');

      return `${d.name}${details ? ` (${details})` : ''} ${d.resultsString}`;
    }).join("\n");

    if (teamId && teamName) {
      prompt += `\n\nHere are the previous race results for ${teamName}'s drivers:\n${previousResults}`;
    } else if (resultsToProcess.length > 0) {
      prompt += `\n\nHere are the previous race results for each driver:\n${previousResults}`;
    }
  }

  if (driverQualiResults) {
    let qualiResultsToProcess = driverQualiResults;
    if (teamId) {
      qualiResultsToProcess = driverQualiResults.filter(d => d.teamId === teamId);
    }

    const previousQualiResults = qualiResultsToProcess.map(d => {
      const details = [
        d.nWins > 0 ? `${d.nWins} poles` : '',
        d.nPodiums > 0 ? `${d.nPodiums} top 3s` : '',
        (d.nWins === 0 && d.nPodiums === 0 && d.nPointsFinishes > 0) ? `${d.nPointsFinishes} top 10s` : ''
      ].filter(Boolean).join(', ');

      return `${d.name}${details ? ` (${details})` : ''} ${d.resultsString}`;
    }).join("\n");

    if (teamId && teamName) {
      prompt += `\n\nHere are the previous qualifying results for ${teamName}'s drivers:\n${previousQualiResults}`;
    } else if (qualiResultsToProcess.length > 0) {
      prompt += `\n\nHere are the previous qualifying results for each driver:\n${previousQualiResults}`;
    }
  }

  if (champions) {
    const previousChampions = Object.values(
      champions.reduce((acc, { season, pos, name, points }) => {
        if (!acc[season]) acc[season] = { season, drivers: [] };
        acc[season].drivers.push(`${pos}. ${name} ${points}pts`);
        return acc;
      }, {})
    )
      .sort((a, b) => b.season - a.season)
      .map(({ season, drivers }) => `${season}\n${drivers.join('\n')}`)
      .join('\n\n');
    prompt += `\n\nIf you want to mention that someone is the reigning champion, here are the last F1 world champions and runner ups:\n${previousChampions}`;
  }

  if (enrichedAllTime.length > 0) {
    let list = enrichedAllTime;

    // Si los objetos tienen teamId y hay filtro, aplícalo
    if (teamId && 'teamId' in (list[0] || {})) {
      list = list.filter(d => d.teamId === teamId);
    }

    // Construye las líneas: "<nombre>: X titles, Y wins, Z podiums, W race starts"
    const lines = list.map(d => {
      const titles = d.totalChampionshipWins ?? 0;
      const wins = d.totalWins ?? 0;
      const podiums = d.totalPodiums ?? 0;
      const starts = d.totalStarts ?? 0;
      const name = d.name || `Driver ${d.id}`;
      const isRookie = Number(seasonYear) === Number(d.firstRace.season);

      const tLbl = titles === 1 ? 'drivers championship' : 'drivers championships';
      const wLbl = wins === 1 ? 'race win' : 'race wins';
      const pLbl = podiums === 1 ? 'podium' : 'podiums';
      const sLbl = 'race starts';

      return `${name} ${isRookie ? '(Rookie)' : ''}: ${titles} ${tLbl}, ${wins} ${wLbl}, ${podiums} ${pLbl}, ${starts} ${sLbl}`;
    }).join('\n');


    if (lines) {
      prompt += `\n\nHere are the stats for each driver in the grid. Drivers not marked with (Rookie) are not rookies anymore. Only mention them if relevant:\n${lines}`;
    }
  }

  return prompt;
}

const ADUO_ENGINE_STAT_LABELS = {
  10: "Power",
  6: "Fuel efficiency",
  14: "Engine durability",
  18: "ERS durability",
  19: "Gearbox durability"
};

const ADUO_ENGINE_STAT_ORDER = [10, 6, 14, 18, 19];

function describeAduoChange(pct) {
  const v = Number(pct) || 0;
  if (v > 0) {
    if (v >= 7) return "significantly improved";
    if (v >= 4) return "notably improved";
    if (v >= 2) return "improved";
    return "slightly improved";
  }
  if (v < 0) {
    if (v <= -7) return "significantly worsened";
    if (v <= -4) return "notably worsened";
    if (v <= -2) return "worsened";
    return "slightly worsened";
  }
  return "unchanged";
}

function buildAduoTemplateArticle(newData) {
  const quarterString = newData?.data?.quarterString || "current";
  const seasonYear = newData?.data?.season;
  const engineImprovements = Array.isArray(newData?.data?.engineImprovements) ? newData.data.engineImprovements : [];

  const headerBits = ["## ADUO window"];
  if (seasonYear != null) headerBits.push(`(${quarterString} quarter, season ${seasonYear})`);
  else headerBits.push(`(${quarterString} quarter)`);

  if (!engineImprovements.length) {
    return `${headerBits.join(" ")}\n\nNo manufacturer upgrade data is available for this window.\n\n---\n\n*Patreon members can generate a full AI-written article (with quotes and extra context) for this turning point.*`;
  }

  const blocks = engineImprovements.map((entry) => {
    const name = entry?.name || "Unknown manufacturer";
    const improvements = entry?.improvements || {};

    const lines = ADUO_ENGINE_STAT_ORDER.map((statId) => {
      const raw = improvements[statId] ?? improvements[String(statId)];
      if (raw === undefined || raw === null) return null;
      const label = ADUO_ENGINE_STAT_LABELS[statId] || `Stat ${statId}`;
      return `- ${label}: ${describeAduoChange(raw)}`;
    }).filter(Boolean);

    return `**${name}**\n${lines.length ? lines.join("\n") : "- No detailed stat breakdown available."}`;
  }).join("\n\n");

  return `${headerBits.join(" ")}\n\nThis turning point summary lists what each engine manufacturer is expected to improve or worsen in this ADUO window.\n\n${blocks}\n\n---\n\n*Patreon members can generate a full AI-written article (with quotes and extra context) for this turning point.*`;
}

async function manageRead(newData, newsList, barProgressDiv, interval, opts = {}) {
  const { force = false, extraContext = '' } = opts;
  const stableKey = newData.stableKey ?? newData.id ?? computeStableKey(newData);

  const normalizedType = newData?.type?.startsWith("turning_point_outcome_")
    ? newData.type.replace("turning_point_outcome_", "turning_point_")
    : newData?.type;

  if (normalizedType === "turning_point_aduo" && !canUseGenAiForNews(newData)) {
    clearInterval(interval);
    if (barProgressDiv) barProgressDiv.style.width = '100%';
    return buildAduoTemplateArticle(newData);
  }

  // 1) Si ya hay texto y NO forzamos, devolvemos el existente
  if (newData.text && !force) {
    clearInterval(interval);
    if (barProgressDiv) barProgressDiv.style.width = '100%';
    return newData.text;
  }

  // 2) Tabla de contextualizadores
  const ctx = {
    race_result: contextualizeRaceResults,
    quali_result: contextualizeQualiResults,
    fake_transfer: contextualizeFakeTransferNews,
    silly_season_rumors: contextualizeSillySeasonTransferNews,
    potential_champion: contextualizePotentialChampion,
    world_champion: contextualizeWorldChampion,
    big_transfer: contextualizeBigTransferConfirm,
    massive_exit: contextualizeBigTransferConfirm,
    massive_signing: contextualizeBigTransferConfirm,
    contract_renewal: contextualizeRenewalNews,
    team_comparison: contextualizeTeamComparison,
    driver_comparison: contextualizeDriverComparison,
    season_review: contextualizeSeasonReview,
    race_reaction: contextualizeRaceReaction,
    next_season_grid: contextualizeNextSeasonGrid,
    feeder_series_review: contextualizeFeederSeriesReview,
    custom_new: contextualizeCustomNews,

    // Turning points: outcome_ y no-outcome comparten handler
    turning_point_dsq: (nd) => contextualizeDSQ(nd, nd.turning_point_type),
    turning_point_transfer: (nd) => contextualizeTurningPointTransfer(nd, nd.turning_point_type),
    turning_point_technical_directive: (nd) => contextualizeTurningPointTechnicalDirective(nd, nd.turning_point_type),
    turning_point_investment: (nd) => contextualizeTurningPointInvestment(nd, nd.turning_point_type),
    turning_point_race_substitution: (nd) => contextualizeTurningPointRaceSubstitution(nd, nd.turning_point_type),
    turning_point_injury: (nd) => contextualizeTurningPointInjury(nd, nd.turning_point_type),
    turning_point_engine_regulation: (nd) => contextualizeTurningPointEngineRegulation(nd, nd.turning_point_type),
    turning_point_preseason_engine_switch: (nd) => contextualizeTurningPointPreseasonEngineSwitch(nd, nd.turning_point_type),
    turning_point_player_child: (nd) => contextualizeTurningPointPlayerChild(nd, nd.turning_point_type),
    turning_point_young_drivers: (nd) => contextualizeTurningPointYoungDrivers(nd, nd.turning_point_type),
    turning_point_aduo: (nd) => contextualizeTurningPointAduo(nd, nd.turning_point_type),
  };

  // 3) Normaliza tipos "turning_point_outcome_*" -> "turning_point_*"
  const normalizeType = (t) =>
    t?.startsWith("turning_point_outcome_")
      ? t.replace("turning_point_outcome_", "turning_point_")
      : t;

  const type = normalizeType(newData.type);
  const handler = ctx[type];
  if (!handler) {
    console.warn("No handler for news type:", newData.type);
  }

  // 4) Progreso visual
  clearInterval(interval); // detenemos el anterior
  let progressInterval;
  try {
    if (barProgressDiv) barProgressDiv.style.width = '30%';
    let progress = 30;
    progressInterval = setInterval(() => {
      progress = Math.min(progress + 1, 98);
      if (barProgressDiv) barProgressDiv.style.width = progress + '%';
      if (progress >= 98) clearInterval(progressInterval);
    }, 450);

    // 5) Construir prompt SOLO si hace falta
    let messages = [];
    const selectedLanguage = getNewsLanguage();
    const expectsJson = selectedLanguage !== DEFAULT_NEWS_LANGUAGE;
    if (handler) {
      let { instruction, context } = await handler(newData);
      const normalDate = excelToDate(newData.date);
      const isoDate = new Date(
        normalDate.getFullYear(),
        normalDate.getMonth(),
        normalDate.getDate()
      ).toISOString().split("T")[0];

      // Add turning point events to context
      let date = newData.date;
      context = await addTurningPointContexts(context, date);

      // Add additional contextual info to the prompt template
      let finalInstruction = `The current date is ${isoDate}\n\n` +
        `\n\nAdd any quote you find apporpiate from the drivers or team principals if involved in the article. ` +
        `\n\nThe title of the article is: "${newData.title}"`;

      //list of 9 or 10 different personalities to chose from so each article has a different tone
      const randomPersonalitiesForAI = ["Positive", "Negative", "Neutral", "Sarcastic", "Optimistic", "Pessimistic", "Humorous", "Serious", "Dramatic", "Inspirational"];
      const persoonality = randomPersonalitiesForAI[Math.floor(Math.random() * randomPersonalitiesForAI.length)];

      finalInstruction += `\n\nAvoid GPT-isms or the typical AI writing format/language, have a ${persoonality} personality.\n\nEvery time a name has (team name) after it, it means their team.\n\nUse **Markdown** formatting in your response for better readability:\n- Use "#" or "##" for main and secondary titles.\n- Always use **bold** driver names and important phrases.\n- ALWAYS use *italics* for quotes or emotional emphasis.\n- Avoid bullet points or lists. Do not include any raw HTML or code blocks\nThe final output must be valid Markdown ready to render as HTML.\n`;

      if (expectsJson) {
        finalInstruction += `\n\nReturn ONLY a JSON object with exactly two keys: "title" and "body".` +
          ` The "title" must be the translated headline in ${selectedLanguage}.` +
          ` The "body" must be the full article in ${selectedLanguage} using Markdown.` +
          ` Do not include the title inside the body. Do not add extra keys or wrap the JSON in code fences.`;
      }

      finalInstruction = replaceLanguagePlaceholder(finalInstruction, selectedLanguage);
      instruction = replaceLanguagePlaceholder(instruction, selectedLanguage);

      // Message 1: Instruction
      messages.push({
        role: "user",
        content: instruction
      });

      if (extraContext.trim()) {
        const shortExtraContext = extraContext.slice(0, 1500);
        messages.push({
          role: "user",
          content: `Additional context that you MUST incorporate:\n${shortExtraContext.trim()}`
        });
      }

      // Message 1: Context Data
      messages.push({
        role: "user",
        content: `Here is context about  results, championship standings, driver stats and important events that happened throughout the season:\n\n${context}`
      });

      // Message 3: Final instructions
      messages.push({
        role: "user",
        content: finalInstruction
      });

      // Keep {{language}} placeholders substituted in every prompt message
      messages = messages.map(m => ({
        ...m,
        content: replaceLanguagePlaceholder(m.content, selectedLanguage)
      }));
    }

    console.log("Final messages for AI:", messages);

    // 6) Llama a la IA y guarda
    const articleText = await askGenAI(messages);
    const parsedJson = tryParseJsonObject(articleText);
    let translatedTitle = "";
    let cleanedArticleText = "";

    if (parsedJson && typeof parsedJson.body === "string" && parsedJson.body.trim()) {
      cleanedArticleText = cleanArticleOutput(parsedJson.body);
      if (typeof parsedJson.title === "string") {
        translatedTitle = parsedJson.title.trim();
      }
    } else {
      cleanedArticleText = cleanArticleOutput(articleText);
    }

    newData.text = cleanedArticleText;
    if (translatedTitle) {
      newData.title = translatedTitle;
      const modalTitle = document.querySelector('#newsModal .modal-title');
      if (modalTitle) {
        modalTitle.textContent = translatedTitle;
      }
      const openedNewsTitle = document.querySelector('.news-item.opened .news-title');
      if (openedNewsTitle) {
        openedNewsTitle.textContent = translatedTitle;
      }
    }
    updateRateLimitsDisplay();

    const patch = { text: cleanedArticleText };
    if (translatedTitle) {
      patch.title = translatedTitle;
    }

    new Command("updateNews", {
      stableKey,
      patch
    }).execute();

    if (barProgressDiv) barProgressDiv.style.width = '100%';
    return cleanedArticleText;

  } finally {
    if (progressInterval) clearInterval(progressInterval);
  }
}

function cleanArticleOutput(rawMd) {
  let md = rawMd || "";

  md = removeLeading(md);
  md = italicizeQuotes(md);

  return md.trim();
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function tryParseJsonObject(raw) {
  if (typeof raw !== "string") return null;
  let text = raw.trim();
  if (!text) return null;

  if (text.startsWith("```")) {
    text = text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
  }

  let parsed = safeJsonParse(text);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    return parsed;
  }

  const first = text.indexOf("{");
  const last = text.lastIndexOf("}");
  if (first !== -1 && last !== -1 && last > first) {
    parsed = safeJsonParse(text.slice(first, last + 1));
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed;
    }
  }

  return null;
}

function removeLeading(md) {
  return md.replace(/^\s*#{1,3}\s.*\n+/, "").trimStart();
}

function italicizeQuotes(md) {
  return md.replace(/"([^"]+)"/g, (match, inner, offset, full) => {
    const before = full[offset - 1] || "";
    const after = full[offset + match.length] || "";
    if (before === "*" || after === "*") {
      return match;
    }
    return `*${match}*`;
  });
}

async function contextualizeCustomNews(newData) {
  const seasonYear = Number(newData?.data?.season_year || currentSeason || 0);
  const promptText = newData?.data?.prompt || "Write a custom Formula 1 article.";
  const imageFile = newData?.data?.image || "";

  let prompt =
    `Write a Formula 1-style news article based on this custom request:\n${promptText}\n\n` +
    `The story must stay coherent with the save context, current standings, teams, and driver situation.\n` +
    `Do not mention raw filenames or that the story was AI-generated.`;

  if (imageFile) {
    prompt += `\n\nA supporting image has been selected for the article. Use it only as loose visual inspiration if it helps the tone.`;
  }

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details for custom news:", err);
    return {
      instruction: prompt,
      context: ""
    };
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointInjury(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 106);
  let prompt;
  let seasonYear = newData.data.season;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }
  prompt = prompt
    .replace(/{{\s*driver\s*}}/g, newData.data.driver_affected?.name || 'the driver')
    .replace(/{{\s*team\s*}}/g, newData.data.team || 'the team')
    .replace(/{{\s*condition\s*}}/g, newData.data.condition?.condition || 'a physical issue')
    .replace(/{{\s*reason\s*}}/g, newData.data.condition?.reason || 'a private medical matter')
    .replace(/{{\s*races_affected_count\s*}}/g, (newData.data.condition?.races_affected?.length || 1))
    .replace(/{{\s*expectedReturnCountry\s*}}/g, newData.data.condition?.expectedReturnCountry || 'a later round');

  if (newData.data.reserve_driver) {
    prompt = prompt.replace(/{{\s*reserve_driver_part\s*}}/g, () => {
      const reserveName = newData.data.reserve_driver?.name || 'the reserve driver';
      const isFreeAgent = !!newData.data.reserve_driver?.isFreeAgent;

      const t = String(newData.data.turningPointType || newData.data.turning_point_type || '')
        .toLowerCase();
      const isPositive = t.includes('positive');
      const isNegative = t.includes('negative');

      // Destinos y contexto
      const inTeam = newData.data.team || 'the team';                 // equipo que sufre la baja (lo usabas arriba)
      const driverNameOut = newData.data.driver_affected?.name || 'the injured driver'; // piloto que se lesiona

      if (isFreeAgent) {
        if (isPositive) {
          return `${reserveName} will join ${inTeam} as a free agent to replace ${driverNameOut}.`;
        } else if (isNegative) {
          return `${reserveName} would have joined ${inTeam} as a free agent to replace ${driverNameOut}.`;
        } else {
          return `${reserveName} is being considered as a free-agent option to replace ${driverNameOut} at ${inTeam}.`;
        }
      } else {
        if (isPositive) {
          return `${reserveName} will be promoted from ${inTeam}'s reserve/academy to replace ${driverNameOut} at ${inTeam}.`;
        } else if (isNegative) {
          return `${reserveName} would have been promoted from ${inTeam}'s reserve/academy to replace ${driverNameOut} at ${inTeam}.`;
        } else {
          return `${reserveName} is being discussed as a promotion candidate from ${inTeam}'s reserve/academy to replace ${driverNameOut} at ${inTeam}.`;
        }
      }
    });
  }

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });
  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}


async function contextualizeTurningPointRaceSubstitution(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 105);
  let prompt;
  let seasonYear = newData.data.season;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }
  prompt = prompt.replace(/{{\s*original_race\s*}}/g, newData.data.originalCountry || 'The original race').
    replace(/{{\s*substitute_race\s*}}/g, newData.data.substituteCountry || 'The substituted race').
    replace(/{{\s*reason\s*}}/g, newData.data.reason || 'The reason');

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointInvestment(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 102);
  let prompt;
  let seasonYear = newData.data.season;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }

  prompt = prompt.replace(/{{\s*team\s*}}/g, newData.data.team || 'The team').
    replace(/{{\s*amount\s*}}/g, newData.data.investmentAmount || 'X').
    replace(/{{\s*share\s*}}/g, newData.data.investmentShare || 'X').
    replace(/{{\s*country\s*}}/g, newData.data.country || 'X');

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeDSQ(newData, type) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 103);
  let prompt;
  let currentSeason = newData.data.currentSeason;
  let teamName = newData.data.team;
  let teamId = newData.data.teamId;
  if (type.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (type.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }

  prompt = prompt.replace(/{{\s*team\s*}}/g, newData.data.team || 'The team').
    replace(/{{\s*adjective\s*}}/g, newData.data.adjective || 'current').
    replace(/{{\s*component\s*}}/g, newData.data.component || 'floor').
    replace(/{{\s*driver_1\s*}}/g, newData.data.driver_1.name || 'Driver 1').
    replace(/{{\s*driver_2\s*}}/g, newData.data.driver_2.name || 'Driver 2').
    replace(/{{\s*driver_1_pos\s*}}/g, newData.data.driver_1.position !== undefined ? newData.data.driver_1.position.toString() : 'X').
    replace(/{{\s*driver_2_pos\s*}}/g, newData.data.driver_2.position !== undefined ? newData.data.driver_2.position.toString() : 'X').
    replace(/{{\s*driver_1_points\s*}}/g, newData.data.driver_1.points !== undefined ? newData.data.driver_1.points.toString() : 'X').
    replace(/{{\s*driver_2_points\s*}}/g, newData.data.driver_2.points !== undefined ? newData.data.driver_2.points.toString() : 'X');

  const command = new Command("fullChampionshipDetailsRequest", {
    season: currentSeason,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const timing = type.includes("positive") ? "after the disqualification" : "";
  const contextData = buildContextualPrompt(resp.content, { timing, teamId, teamName, seasonYear: currentSeason });

  return {
    instruction: prompt,
    context: contextData
  };

}

async function contextualizeTurningPointTechnicalDirective(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 100);
  let prompt;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }
  let seasonYear = newData.data.season;

  const teams = newData.data.effectOnEachteam;
  //get the best 2 teams and worse 2 by performanceGainLoss. Each team is an object where the key is the teamId and it has an object that has teamName and performanceGainLoss
  const teamPerformances = Object.entries(teams).map(([teamId, { teamName, performanceGainLoss }]) => ({
    teamId,
    teamName,
    performanceGainLoss
  }));

  const bestTeams = teamPerformances.sort((a, b) => b.performanceGainLoss - a.performanceGainLoss).slice(0, 2);
  const worstTeams = teamPerformances.sort((a, b) => a.performanceGainLoss - b.performanceGainLoss).slice(0, 2);

  prompt = prompt.replace(/{{\s*component\s*}}/g, newData.data.component || 'The component').
    replace(/{{\s*best_team\s*}}/g, bestTeams[0]?.teamName || 'The team').
    replace(/{{\s*second_best\s*}}/g, bestTeams[1]?.teamName || 'The team').
    replace(/{{\s*worse_team\s*}}/g, worstTeams[0]?.teamName || 'The team').
    replace(/{{\s*second_worse\s*}}/g, worstTeams[1]?.teamName || 'The team').
    replace(/{{\s*reason\s*}}/g, newData.data.reason || 'The reason')

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointEngineRegulation(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 107);
  let prompt;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }

  const seasonYear = newData.data.season;
  const changeType = newData.data.changeType || "minor";
  const changeArea = newData.data.mainChangeArea || "engine regulations";
  const winners = Array.isArray(newData.data.winnerNames) ? newData.data.winnerNames : [];
  const losers = Array.isArray(newData.data.loserNames) ? newData.data.loserNames : [];

  const formatList = (list, fallback) => {
    if (!list.length) return fallback;
    if (list.length === 1) return list[0];
    if (list.length === 2) return `${list[0]} and ${list[1]}`;
    return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
  };

  const winnerNames = formatList(winners, "several manufacturers");
  const loserNames = formatList(losers, "a few rivals");

  prompt = prompt
    .replace(/{{\s*type\s*}}/g, changeType)
    .replace(/{{\s*change_area\s*}}/g, changeArea)
    .replace(/{{\s*winner_names\s*}}/g, winnerNames)
    .replace(/{{\s*loser_names\s*}}/g, loserNames);

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointPreseasonEngineSwitch(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 110);
  if (!promptTemplateEntry) {
    console.warn("Missing preseason engine switch prompt template (new_type 110).");
    return;
  }

  let prompt = promptTemplateEntry.prompt;
  if (turningPointType?.includes("positive")) prompt = promptTemplateEntry.positive_prompt;
  else if (turningPointType?.includes("negative")) prompt = promptTemplateEntry.negative_prompt;

  const data = newData.data || {};
  prompt = prompt
    .replace(/{{\s*team\s*}}/g, data.team || "the team")
    .replace(/{{\s*old_engine\s*}}/g, data.oldEngineName || "its planned supplier")
    .replace(/{{\s*new_engine\s*}}/g, data.newEngineName || "a rival supplier")
    .replace(/{{\s*reason\s*}}/g, data.reason || "late technical and logistical complications")
    .replace(/{{\s*chassis_adaptability\s*}}/g, data.chassisAdaptability || "the chassis was designed to accommodate a late supplier change");

  const command = new Command("fullChampionshipDetailsRequest", { season: data.season });
  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching championship context for preseason engine switch:", err);
    return;
  }

  return {
    instruction: prompt,
    context: buildContextualPrompt(resp.content, { seasonYear: data.season })
  };
}

async function contextualizeTurningPointPlayerChild(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 111);
  if (!promptTemplateEntry) return;

  let prompt = promptTemplateEntry.prompt;
  if (turningPointType?.includes("positive")) prompt = promptTemplateEntry.positive_prompt;
  else if (turningPointType?.includes("negative")) prompt = promptTemplateEntry.negative_prompt;

  const data = newData.data || {};
  prompt = prompt
    .replace(/{{\s*child_name\s*}}/g, data.childName || "the young driver")
    .replace(/{{\s*nationality\s*}}/g, data.childNationality || "")
    .replace(/{{\s*player_name\s*}}/g, data.playerName || "the team principal")
    .replace(/{{\s*player_team\s*}}/g, data.playerTeam || "the player's team")
    .replace(/{{\s*f3_team\s*}}/g, data.f3Team || "the Formula 3 team")
    .replace(/{{\s*replaced_driver\s*}}/g, data.replacedDriver?.name || "the incumbent driver")
    .replace(/{{\s*reason\s*}}/g, data.reason || "a late line-up review");

  let context = "";
  try {
    const response = await new Command("fullFeederSeriesDetailsRequest", { season: data.season }).promiseExecute();
    context = buildContextualPrompt(response.content?.f3 || {}, { seasonYear: data.season });
  } catch (error) {
    console.error("Error fetching Formula 3 context for player child turning point:", error);
  }

  context += `\n\n${data.childName} is the son of ${data.playerName}, team principal at ${data.playerTeam}. Proposed F3 change: ${data.childName} would join ${data.f3Team} in car ${data.posInTeam}, replacing ${data.replacedDriver?.name}. Reason: ${data.reason}.`;
  return { instruction: prompt, context };
}

async function contextualizeTurningPointAduo(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 109);
  let prompt = promptTemplateEntry?.prompt;
  if (!prompt) {
    console.warn("Missing turning point prompt template for ADUO (new_type 109).");
    return;
  }

  const seasonYear = newData.data.season;
  const manufacturers = newData.data.manufacturers || "several manufacturers";
  const numberPeriod = newData.data.quarterString || "current";
  const engineImprovements = Array.isArray(newData.data.engineImprovements) ? newData.data.engineImprovements : [];

  const getBoostLabel = (pct) => {
    if (pct >= 7) return "a huge boost";
    if (pct >= 4) return "a big boost";
    if (pct >= 2) return "a solid gain";
    if (pct > 0) return "a small increase";
    if (pct === 0) return "little to no change";
    if (pct > -1) return "a slight step backwards";
    return "a noticeable drop";
  };

  const getAvgChange = (improvements) => {
    if (!improvements) return 0;
    let sum = 0;
    let count = 0;
    for (const statId of Object.keys(improvements)) {
      sum += Number(improvements[statId]) || 0;
      count += 1;
    }
    return count ? (sum / count) : 0;
  };

  const getPowerChange = (improvements) => {
    if (!improvements) return null;
    if (improvements[10] !== undefined) return Number(improvements[10]) || 0;
    if (improvements["10"] !== undefined) return Number(improvements["10"]) || 0;
    return null;
  };

  const upgradesSummary = engineImprovements.length
    ? engineImprovements.map(e => {
      const name = e.name || "Unknown manufacturer";
      const improvements = e.improvements || {};

      const avg = getAvgChange(improvements);
      const power = getPowerChange(improvements);

      if (power === null) {
        return `- ${name}: expected to make ${getBoostLabel(avg)} overall.`;
      }

      const powerLabel = getBoostLabel(power);
      const avgLabel = getBoostLabel(avg);
      if (powerLabel === avgLabel) {
        return `- ${name}: expected to make ${powerLabel} overall, including in power.`;
      }
      return `- ${name}: expected to get ${powerLabel} in power, with ${avgLabel} across the rest of the package.`;
    }).join("\n")
    : "No manufacturers were clearly identified for upgrades in this ADUO window.";

  prompt = prompt
    .replace(/{{\s*manufacturers\s*}}/g, manufacturers)
    .replace(/{{\s*number_period\s*}}/g, numberPeriod)
    .replace(/{{\s*upgrade_summary\s*}}/g, upgradesSummary);

  const engineAllocations = window.__ENGINE_ALLOCATIONS__;
  const engineNames = window.__ENGINE_NAMES__;
  if (engineAllocations && typeof engineAllocations === "object") {
    const teamIds = Object.keys(engineAllocations)
      .map((id) => Number(id))
      // Hide "Team 32" when custom team is not enabled (renderer removes combined_dict[32] in that case).
      .filter((id) => id !== 32 || (32 in combined_dict))
      .sort((a, b) => a - b);

    const lines = teamIds.map((teamId) => {
      const engineId = Number(engineAllocations[String(teamId)]);
      const teamName = combined_dict[teamId] || `Team ${teamId}`;
      const engineName = engineNames?.[engineId] || `Engine ${engineId}`;
      return `- ${teamName}: ${engineName}`;
    });

    if (lines.length) {
      prompt += `\n\nCurrent engine allocations:\n${lines.join("\n")}`;
    }
  }

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointYoungDrivers(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 108);
  let prompt;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }

  const prospects = Array.isArray(newData.data.prospects) ? newData.data.prospects : [];
  const prospectsList = prospects.map(p => {
    const series = p.series || "Junior";
    const age = p.age != null ? `age ${p.age}` : "age unknown";
    const pos = p.position != null ? `P${p.position}` : "";
    const points = p.points != null ? `${p.points} pts` : "";
    return `${p.name} (${series}, ${age}, ${pos}, ${points})`;
  }).join("\n");

  const seriesSet = new Set(prospects.map(p => p.series).filter(Boolean));
  const seriesList = Array.from(seriesSet).filter(s => s !== "Free");
  let seriesContext = "";
  if (seriesSet.size === 0) {
    seriesContext = "There is no confirmed series breakdown for these prospects.";
  } else if (seriesSet.size === 1 && seriesSet.has("Free")) {
    seriesContext = "The standout names this year are drivers from regional formulas outside the main junior championships.";
  } else if (seriesSet.has("Free") && seriesList.length) {
    seriesContext = `The shortlist includes drivers from ${seriesList.join(" and ")} as well as drivers from regional formulas outside those championships.`;
  } else {
    seriesContext = `The shortlist includes drivers from ${seriesList.join(" and ")}.`;
  }

  prompt = prompt
    .replace(/{{\s*driver1\s*}}/g, newData.data.driver1 || "a leading prospect")
    .replace(/{{\s*driver2\s*}}/g, newData.data.driver2 || "another leading prospect")
    .replace(/{{\s*prospects_list\s*}}/g, prospectsList || "No prospect data available.");

  if (seriesContext) {
    prompt += `\n\n${seriesContext}`;
  }

  const seasonYear = newData.data.season;
  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  let contextData = buildContextualPrompt(resp.content, { seasonYear });
  if (prospectsList) {
    contextData += `\n\nYoung prospects summary:\n${prospectsList}`;
  }

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTurningPointTransfer(newData, turningPointType) {
  const promptTemplateEntry = turningPointsTemplates.find(t => t.new_type === 101);
  let prompt;
  if (turningPointType.includes("positive")) {
    prompt = promptTemplateEntry.positive_prompt;
  }
  else if (turningPointType.includes("negative")) {
    prompt = promptTemplateEntry.negative_prompt;
  }
  else {
    prompt = promptTemplateEntry.prompt;
  }

  let seasonYear = newData.data.season;
  let driverInTeam = combined_dict[newData.data.driver_in.teamId] || 'the previous team';

  prompt = prompt.replace(/{{\s*driver_in\s*}}/g, newData.data.driver_in.name || 'The driver').
    replace(/{{\s*driver_out\s*}}/g, newData.data.driver_out.name || 'The driver').
    replace(/{{\s*team\s*}}/g, newData.data.team || 'The team').
    replace(/{{\s*driver_in_team\s*}}/g, driverInTeam || 'The previous team')

  let drivers = [
    {
      driverId: newData.data.driver_in.id,
      teamId: newData.data.driver_in.teamId,
      name: newData.data.driver_in.name,
      team: combined_dict[newData.data.driver_in.teamId]
    }
  ]

  let date = newData.date;

  const command = new Command("transferRumorRequest", {
    drivers,
    date
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching transfer rumor:", err);
    return;
  }

  if (newData.data.driver_substitute && turningPointType.includes("positive")) {
    let driverSubstituteTeam = combined_dict[newData.data.driver_substitute.teamId] || '';
    prompt = prompt.replace(
      /{{\s*driver_substitute_part\s*}}/g,
      () => {
        const substituteName = newData.data.driver_substitute.name;
        const driverInName = newData.data.driver_in.name;
        const inTeam = driverInTeam || 'the team';

        let fromPart;

        if (driverSubstituteTeam) {
          if (driverSubstituteTeam === driverInTeam) {
            fromPart = `from the ${inTeam}'s academy program`;
          } else {
            fromPart = `from ${driverSubstituteTeam}`;
          }
        } else {
          fromPart = 'as a free agent';
        }

        return `${substituteName} will sign for ${inTeam} as a substitute for ${driverInName}, coming ${fromPart}.`;
      }
    );
  }
  else {
    prompt = prompt.replace(/{{\s*driver_substitute_part\s*}}/g, '');
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeWorldChampion(newData) {
  const promptTemplateEntry = newsPromptsTemaplates.find(t => t.new_type === 9);
  if (!promptTemplateEntry) {
    console.error("Prompt template for new_type 8 not found!");
    return "Error: Prompt template not found.";
  }
  let prompt = promptTemplateEntry.prompt;

  prompt = prompt.replace(/{{\s*driver_name\s*}}/g, newData.data.driver_name || 'The leading driver');
  prompt = prompt.replace(/{{\s*season_year\s*}}/g, newData.data.season_year || 'the current season');
  prompt = prompt.replace(/{{\s*circuit\s*}}/g, newData.data.circuit_name || 'the upcoming circuit');
  prompt = prompt.replace(/{{\s*rival_driver_name\s*}}/g, newData.data.rival_driver_name || 'their closest rival');
  prompt = prompt.replace(/{{\s*driver_points\s*}}/g, newData.data.driver_points !== undefined ? newData.data.driver_points.toString() : 'current');
  prompt = prompt.replace(/{{\s*rival_points\s*}}/g, newData.data.rival_points !== undefined ? newData.data.rival_points.toString() : 'current');

  const command = new Command("raceDetailsRequest", {
    raceid: newData.data.raceId,
  });

  let standingsResp = '';
  let contextData = "";

  try {
    standingsResp = await command.promiseExecute();
    if (standingsResp && standingsResp.content) {

      const raceNumber = standingsResp.content.racesNames.length + 1;

      const numberOfRace = `The title was sealed after race ${raceNumber} out of ${standingsResp.content.nRaces} in this season.`;

      prompt += `\n\n${numberOfRace}`;

      contextData = buildContextualPrompt(standingsResp.content, { timing: "after this race", seasonYear: newData.data.season_year });
    } else {
      prompt += "\n\nCould not retrieve current championship standings.";
    }
  } catch (err) {
    console.error("Error fetching standings for potential champion news:", err);
    prompt += "\n\nError fetching championship standings.";
  }

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizePotentialChampion(newData) {
  const promptTemplateEntry = newsPromptsTemaplates.find(t => t.new_type === 8);
  if (!promptTemplateEntry) {
    console.error("Prompt template for new_type 8 not found!");
    return "Error: Prompt template not found.";
  }
  let prompt = promptTemplateEntry.prompt;


  prompt = prompt.replace(/{{\s*driver_name\s*}}/g, newData.data.driver_name || 'The leading driver');
  prompt = prompt.replace(/{{\s*season_year\s*}}/g, newData.data.season_year || 'the current season');
  prompt = prompt.replace(/{{\s*circuit\s*}}/g, newData.data.circuit_name || 'the upcoming circuit');
  prompt = prompt.replace(/{{\s*rival_driver_name\s*}}/g, newData.data.rival_driver_name || 'their closest rival');
  prompt = prompt.replace(/{{\s*driver_points\s*}}/g, newData.data.driver_points !== undefined ? newData.data.driver_points.toString() : 'current');
  prompt = prompt.replace(/{{\s*rival_points\s*}}/g, newData.data.rival_points !== undefined ? newData.data.rival_points.toString() : 'current');



  const command = new Command("raceDetailsRequest", {
    raceid: parseInt(newData.data.raceId) - 1,
  });

  let standingsResp, previousRaces = '';
  let contextData = "";

  try {
    standingsResp = await command.promiseExecute();
    if (standingsResp && standingsResp.content) {
      const c = standingsResp.content;
      const raceNumber = c.racesNames.length + 1;

      // Arregla el doble "sealed sealed"
      const numberOfRace = `The title could be sealed after race ${raceNumber} out of ${c.nRaces} this season.`;
      prompt += `\n\n${numberOfRace}`;

      // Contexto antes de esta carrera
      contextData = buildContextualPrompt(c, { timing: "before this race", seasonYear: newData.data.season_year });

      // Reglas de puntos (tal cual las comunicas)
      prompt += `\n\nThe maximum amount of points for the winner in each race is ${c.pointsSchema.twoBiggestPoints[0]}.
      \nIn each sprint race the maximum points for the winner is 8.
      \n${c.pointsSchema.isLastraceDouble ? 'The last race of the season awards double points.' : ''}
      \n${c.pointsSchema.fastestLapBonusPoint ? 'There is also 1 bonus point for the fastest lap (top 10 finish required).' : ''}
      \n${c.pointsSchema.poleBonusPoint ? 'There is also 1 bonus point for pole position in qualifying.' : ''}`;

      // === NUEVO: carreras después de esta (quitamos la primera de remainingRaces) ===
      const rem = Array.isArray(c.remainingRaces) ? c.remainingRaces : [];
      const afterThis = rem.length > 0 ? rem.slice(1) : [];

      if (afterThis.length > 0) {
        const racesText = afterThis
          .map(r => `${r.trackName}${r.sprint ? " (Sprint)" : ""}`)
          .join(", ");
        prompt += `\n\nAfter this race, there will be ${afterThis.length} more: ${racesText}.`;
      } else {
        prompt += `\n\nAfter this race, there will be no more races left.`;
      }

      // === NUEVO: cálculo de puntos máximos aún disponibles DESPUÉS de esta carrera ===
      const schema = c.pointsSchema;
      const raceWinPts = Number(schema.twoBiggestPoints?.[0] ?? 25); // fallback 25
      const sprintWinPts = 8; // según tu texto
      const flBonus = schema.fastestLapBonusPoint ? 1 : 0;
      const poleBonus = schema.poleBonusPoint ? 1 : 0;

      // Sumamos por cada carrera restante (afterThis)
      // Si isLastraceDouble, duplicamos SOLO los puntos de carrera de la última prueba.
      let maxRemaining = 0;
      for (let i = 0; i < afterThis.length; i++) {
        const r = afterThis[i];
        const isLast = i === afterThis.length - 1;
        const baseRacePts = schema.isLastraceDouble && isLast ? raceWinPts * 2 : raceWinPts;
        const sprintPts = r.sprint ? sprintWinPts : 0;

        // Nota: asumimos que los bonus (pole/FL) NO se duplican aunque la última carrera tenga doble puntuación.
        maxRemaining += baseRacePts + sprintPts + flBonus + poleBonus;
      }

      prompt += `\n\nThe maximum number of points still available after this race is ${maxRemaining}.`;
    } else {
      prompt += "\n\nCould not retrieve current championship standings.";
    }
  } catch (err) {
    console.error("Error fetching standings for potential champion news:", err);
    prompt += "\n\nError fetching championship standings.";
  }

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeSillySeasonTransferNews(newData) {
  let season = newData.season;
  const date = newData.date || null;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 4).prompt;
  prompt = prompt.replace(/{{\s*season\s*}}/g, season);

  const command = new Command("transferRumorRequest", {
    drivers: newData.data.drivers,
    date: date
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear: season });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeFakeTransferNews(newData) {
  let driverName = newData.data.drivers[0].name;
  let teamName = newData.data.drivers[0].team;
  const date = newData.date || null;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 7).prompt;
  prompt = prompt.replace(/{{\s*driver1\s*}}/g, driverName)
    .replace(/{{\s*team1\s*}}/g, teamName);

  const command = new Command("transferRumorRequest", {
    drivers: newData.data.drivers,
    date: date
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  prompt += `\n\nHere are the transfers that you have to talk about:\n`;

  resp.content.driverMap.forEach((d) => {
    prompt += `${d.name} could be leaving ${d.actualTeam} ${d.potentialTeam ? " for " + d.potentialTeam : ""} ${d.potentialSalary ? "with an expected salary of around " + d.potentialSalary : ""}\n`;

    prompt += `\n\nHere are the previous results of ${d.actualTeam} in recent years:\n`;
    d.actualTeamPreviousResults.forEach((t) => {
      prompt += `${t.season} - ${getOrdinalSuffix(t.position)} ${t.points}pts\n`;
    })

    prompt += `\n\nHere are the teams that ${d.name} has driven for in recent years:\n`;
    d.previouslyDrivenTeams.forEach((t) => {
      prompt += `${t.season} - ${t.teamName}\n`;
    });
  });

  const contextData = buildContextualPrompt(resp.content, { timing: "after the last race", seasonYear: resp.content.season });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeNextSeasonGrid(newData) {
  let season = newData.data.season_year;
  const date = newData.date || null;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 19).prompt;
  prompt = prompt.replace(/{{\s*season_year\s*}}/g, season);
  const command = new Command("fullChampionshipDetailsRequest", {
    season: season,
    date: date
  }
  );
  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  function buildTeamLineupSection(title, teams, driversKey) {
    return [
      `\n\n${title}\n`,
      ...Object.values(teams).map(team =>
        [
          `\n\n**${team.name}**:\n\n`,
          team[driversKey].map(d => `- ${d.name}`).join('\n'),
        ].join('')
      )
    ].join('');
  }

  prompt += buildTeamLineupSection(
    `Here is the confirmed team lineup for each team for the next season (${season}):`,
    newData.data.teams,
    'driversNextSeason'
  );

  prompt += buildTeamLineupSection(
    `Here are the driver line ups for each team in the season that just ended (${season - 1}):`,
    newData.data.teams,
    'driversThisSeason'
  );

  const contextData = buildContextualPrompt(resp.content, { seasonYear: season - 1 });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeBigTransferConfirm(newData) {
  let driverName = newData.data.driver1
  let potentialTeam = newData.data.team1
  let originalTeam = newData.data.team2
  const date = newData.date || null;

  let newType = 6;
  if (newData.type.includes("massive_exit")) {
    newType = 18;
  }

  let prompt = newsPromptsTemaplates.find(t => t.new_type === newType).prompt;
  prompt = prompt.replace(/{{\s*driver1\s*}}/g, driverName)
    .replace(/{{\s*team1\s*}}/g, potentialTeam)
    .replace(/{{\s*team2\s*}}/g, originalTeam);


  let drivers = [{
    driverId: newData.data.driverId,
    name: driverName,
    team: originalTeam,
    teamId: newData.data.team2Id,
    previouslyDrivenTeams: newData.data.previouslyDrivenTeams,
    potentialSalary: newData.data.salary,
    potentialYearEnd: newData.data.endSeason
  }]

  const command = new Command("transferRumorRequest", {
    drivers: drivers,
    date: date
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const confirmedTransfer = resp.content.driverMap.map(d => ({
    driver: d.name,
    leavingTeam: d.actualTeam,
    joiningTeam: d.potentialTeam,
    salary: d.potentialSalary,
    currentTeamRecentHistory: d.actualTeamPreviousResults.map(t => ({
      season: t.season,
      position: t.position,
      points: t.points
    })),
    driverHistory: d.previouslyDrivenTeams.map(t => ({
      season: t.season,
      team: t.teamName
    }))
  }));

  const contextData = buildContextualPrompt(resp.content, { timing: "after this race", seasonYear: resp.content.season });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeRenewalNews(newData) {
  let driverName = newData.data.driver1
  let potentialTeam = newData.data.team1
  let originalTeam = newData.data.team2

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 10).prompt;
  prompt = prompt.replace(/{{\s*driver1\s*}}/g, driverName)
    .replace(/{{\s*team1\s*}}/g, potentialTeam);


  let drivers = [{
    driverId: newData.data.driverId,
    name: driverName,
    team: originalTeam,
    teamId: newData.data.team2Id,
    previouslyDrivenTeams: newData.data.previouslyDrivenTeams,
    potentialSalary: newData.data.salary,
    potentialYearEnd: newData.data.endSeason
  }]

  const date = newData.date || null;

  const command = new Command("transferRumorRequest", {
    drivers: drivers,
    date: date
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { timing: "after this race", seasonYear: resp.content.season });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeTeamComparison(newData) {
  let team1 = combined_dict[newData.data.team.teamId];
  let seasonYear = newData.data.season;
  let compType = newData.data.compType;
  let ptsDif = Math.abs(newData.data.team.drop);
  let promptId;
  if (compType === "good") {
    promptId = 12
  }
  else {
    promptId = 11
  }


  let prompt = newsPromptsTemaplates.find(t => t.new_type === promptId).prompt;
  prompt = prompt.replace(/{{\s*team1\s*}}/g, team1)
    .replace(/{{\s*actualSeason\s*}}/g, seasonYear)
    .replace(/{{\s*lastSeason\s*}}/g, seasonYear - 1);

  const command = new Command("teamComparisonRequest", {
    team: newData.data.team.teamId,
    season: seasonYear,
    date: newData.date
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const currentContextData = {
    driverStandings: resp.content.currentDriverStandings,
    teamStandings: resp.content.currentTeamStandings,
    driversResults: resp.content.currentDriversResults,
    racesNames: resp.content.currentRacesNames,
    enrichedAllTime: resp.content.enrichedAllTime
  };

  const contextData = buildContextualPrompt(currentContextData, { teamId: newData.data.team.teamId, teamName: team1, seasonYear });

  const oldRacesNames = resp.content.oldRacesNames.join(', ');
  const oldSeasonResults = resp.content.oldDriversResults
    .filter(d => d.teamId === newData.data.team.teamId)
    .map(d => `${d.name} - ${d.resultsString}`)
    .join("\n");

  prompt += `\n\nHere are the results from ${team1}'s drivers in ${seasonYear - 1}: ${oldRacesNames}\n`;
  prompt += `\n\n${oldSeasonResults}`;

  prompt += `\n\nHere are the previous results of ${team1} in recent years:\n`;
  resp.content.previousResultsTeam.forEach((t) => {
    if (t.season !== seasonYear) {
      prompt += `${t.season} - ${getOrdinalSuffix(t.position)} ${t.points}pts\n`;
    }
  });


  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeQualiResults(newData) {
  let poleName = newData.data.first;
  let seasonYear = newData.data.seasonYear
  let circuit = countries_data[races_names[parseInt(newData.data.trackId)]].country;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 1).prompt;
  prompt = prompt.replace(/{{\s*pole_driver\s*}}/g, poleName)
    .replace(/{{\s*season_year\s*}}/g, seasonYear)
    .replace(/{{\s*circuit\s*}}/g, circuit);


  const raceId = newData?.data?.raceId ?? Number.parseInt(newData?.id?.split("_")?.[2], 10);

  const command = new Command("qualiDetailsRequest", {
    raceid: raceId,
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const raceNumber = resp.content.racesNames.length + 1;

  const numberOfRace = `This was qualifying ${raceNumber} out of ${resp.content.nRaces} in this season.`;

  prompt += `\n\n${numberOfRace}`;

  const qualiResults = resp.content.details.map(row => ({
    position: row.pos,
    name: row.name,
    team: combined_dict[row.teamId],
    gapToPole: row.gapToPole.toFixed(3),
    fastestLap: row.fastestLap
  }));

  prompt += `\n\nHere are the full qualifying results:\n`;

  const totalDrivers = qualiResults.length;

  qualiResults.forEach((result, index) => {
    const position = result.position;

    if (position === 11) {
      prompt += `\n-- Q2 --\n`;
    }

    if (
      (totalDrivers <= 20 && position === 16) ||
      (totalDrivers > 20 && position === 17)
    ) {
      prompt += `\n-- Q1 --\n`;
    }

    prompt += `${position}. ${result.name} (${result.team}) ${result.fastestLap}` +
      `${result.gapToPole > 0 ? ` +${result.gapToPole}s` : ''}\n`;
  });

  const contextData = buildContextualPrompt(resp.content, { timing: "before this race", seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}


async function contextualizeRaceResults(newData) {
  let winnerName = newData.data.first;
  let seasonYear = newData.data.seasonYear
  let circuit = countries_data[races_names[parseInt(newData.data.trackId)]].country;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 2).prompt;
  prompt = prompt.replace(/{{\s*winner\s*}}/g, winnerName)
    .replace(/{{\s*season_year\s*}}/g, seasonYear)
    .replace(/{{\s*circuit\s*}}/g, circuit);

  const raceId = newData?.data?.raceId ?? Number.parseInt(newData?.id?.split("_")?.[2], 10);
  const command = new Command("raceDetailsRequest", {
    raceid: raceId,
  }
  );

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching race details:", err);
    return;
  }

  const raceNumber = resp.content.racesNames.length + 1;
  const numberOfRace = `This was race ${raceNumber} out of ${resp.content.nRaces} in this season.`;
  prompt += `\n\n${numberOfRace}`;

  const raceDetails = resp.content.details.map(row => ({
    position: row.pos,
    name: row.name,
    team: combined_dict[row.teamId],
    startPos: row.grid,
    gap: row.gapToWinner > 0 ? `${Number(row.gapToWinner.toFixed(3))}s` : row.gapLaps > 0 ? `${row.gapLaps} laps` : ``,
    status: row.dnf !== 1 ? `+${row.points} pts` : 'DNF'
  }));

  prompt += `\n\nHere are the full race results:\n`;
  raceDetails.forEach(result => {
    prompt += `${result.position}. ${result.name} (${result.team}) | Grid P${result.startPos} | +${result.gap} | ${result.status}\n`;
  });

  const safetyCars = resp.content.details[0].safetyCar;
  const virtualSafetyCars = resp.content.details[0].virtualSafetyCar;
  const safetyCarPhrase = `\n\nThere were ${safetyCars} safety car${safetyCars > 1 ? "s" : ""} and ${virtualSafetyCars} virtual safety car${virtualSafetyCars > 1 ? "s" : ""} during the race.`
  prompt += safetyCarPhrase;

  const top3 = resp.content.driverOfTheDayInfo;
  if (Array.isArray(top3) && top3.length > 0) {
    const first = top3[0];
    const second = top3[1];
    const third = top3[2];
    const driverOfTheDayPhrase = `
      \n\nThe Driver of the Day award went to ${first.name} (${combined_dict[first.teamId]}).\n${second ? `In second place was ${second.name} (${combined_dict[second.teamId]}),` : ''}${third ? ` followed by ${third.name} (${combined_dict[third.teamId]}).` : ''}\n\nWrite a paragraph analyzing why ${first.name.split(' ')[0]} might have received the award, and why the fans also voted for ${second ? second.name.split(' ')[0] : ''}${second && third ? ' and ' : ''}${third ? third.name.split(' ')[0] : ''}.
    `;
    prompt += driverOfTheDayPhrase;
  }

  if (resp.content.sprintDetails.length > 0) {
    prompt += `\n\nThere was a sprint race held on Saturday, which was won by ${resp.content.sprintDetails[0].name} (${combined_dict[resp.content.sprintDetails[0].teamId]}). Dedicate a paragraph discussing the sprint results`;
  }

  const contextData = buildContextualPrompt(resp.content, { timing: "after this race", seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeDriverComparison(newData) {
  let driver1 = newData.data.drivers[0].name;
  let driver2 = newData.data.drivers[1].name;
  let teamId = newData.data.teamId;
  let seasonYear = newData.data.season;
  let prompt = newsPromptsTemaplates.find(t => t.new_type === 13).prompt;
  prompt = prompt.replace(/{{\s*driver1\s*}}/g, driver1)
    .replace(/{{\s*driver2\s*}}/g, driver2)
    .replace(/{{\s*team1\s*}}/g, combined_dict[teamId])
    .replace(/{{\s*actualSeason\s*}}/g, seasonYear)

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;
  try {
    resp = await command.promiseExecute();
  } catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { teamId, teamName: combined_dict[teamId], seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeRaceReaction(newData) {
  let adjective = newData.data.adjective;
  let seasonYear = newData.data.seasonYear;
  let happyDriver = newData.data.randomHappyDriver.name;
  let unhappyDriver = newData.data.randomUnHappyDriver.name;
  let circuit = newData.data.circuit;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === 16).prompt;
  prompt = prompt.replace(/{{\s*adjective\s*}}/g, adjective)
    .replace(/{{\s*season_year\s*}}/g, seasonYear)
    .replace(/{{\s*happy_driver\s*}}/g, happyDriver)
    .replace(/{{\s*unhappy_driver\s*}}/g, unhappyDriver)
    .replace(/{{\s*circuit\s*}}/g, circuit);

  const command = new Command("raceDetailsRequest", {
    raceid: newData.data.raceId,
  });
  let resp;

  try {
    resp = await command.promiseExecute();
  }
  catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const raceResults = resp.content.details.map(row => {
    const gapStr =
      row.gapToWinner > 0
        ? `${Number(row.gapToWinner.toFixed(3))} seconds`
        : row.gapLaps > 0
          ? `${row.gapLaps} laps`
          : `0 seconds`;
    return {
      position: row.pos,
      name: row.name,
      team: combined_dict[row.teamId],
      startPos: row.grid,
      gap: gapStr,
      status: row.dnf !== 1 ? `+${row.points} pts` : 'DNF'
    };
  });

  prompt += `\n\nHere are the race results:\n`;
  raceResults.forEach(r => {
    prompt += `${r.position}. ${r.name} (${r.team}) - Started: P${r.startPos}, Gap: ${r.gap}, Status: ${r.status}\n`;
  });

  const top3 = resp.content.driverOfTheDayInfo;

  if (Array.isArray(top3) && top3.length > 0) {
    const first = top3[0];
    const second = top3[1];
    const third = top3[2];

    const driverOfTheDayPhrase = `
      \n\nThe Driver of the Day award went to ${first.name} (${combined_dict[first.teamId]}).\n${second ? `In second place was ${second.name} (${combined_dict[second.teamId]}),` : ''}${third ? ` followed by ${third.name} (${combined_dict[third.teamId]}).` : ''}\n\nWrite a paragraph analyzing why ${first.name.split(' ')[0]} might have received the award, and why the fans also voted for ${second ? second.name.split(' ')[0] : ''}${second && third ? ' and ' : ''}${third ? third.name.split(' ')[0] : ''}.
    `;

    prompt += driverOfTheDayPhrase;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeFeederSeriesReview(newData) {
  let seasonYear = newData.data.season_year;
  const f2ChampionData = newData.data.f2_champion;
  const f3ChampionData = newData.data.f3_champion;
  let f2_champion = (typeof f2ChampionData === "string") ? f2ChampionData : f2ChampionData?.name;
  let f3_champion = (typeof f3ChampionData === "string") ? f3ChampionData : f3ChampionData?.name;
  let prompt = newsPromptsTemaplates.find(t => t.new_type === 20).prompt;
  prompt = prompt.replace(/{{\s*season_year\s*}}/g, seasonYear)
    .replace(/{{\s*f2_champion\s*}}/g, f2_champion)
    .replace(/{{\s*f3_champion\s*}}/g, f3_champion);

  const command = new Command("fullFeederSeriesDetailsRequest", {
    season: seasonYear
  });
  let resp;
  try {
    resp = await command.promiseExecute();
  }
  catch (err) {
    console.error("Error fetching full championship details:", err);
    return { instruction: prompt, context: "" };
  }

  const f2Context = buildContextualPrompt({ enrichedAllTime: [], ...(resp.content?.f2 || {}) }, {
    seasonYear,
    timing: "(Formula 2)"
  });
  const f3Context = buildContextualPrompt({ enrichedAllTime: [], ...(resp.content?.f3 || {}) }, {
    seasonYear,
    timing: "(Formula 3)"
  });

  const contextData =
    `For Formula 2 and Formula 3, each race weekend includes a Sprint and a Main race.\n` +
    `In the driver results strings, the format is: Main result (SPR Sprint result).\n` +
    `\n\n=== Formula 2 ===\n${f2Context}\n\n=== Formula 3 ===\n${f3Context}`;

  return {
    instruction: prompt,
    context: contextData
  };
}

async function contextualizeSeasonReview(newData) {
  let seasonYear = newData.data.season;
  let driver1 = newData.data.firstDriver.name;
  let driver2 = newData.data.secondDriver.name;
  let team1 = combined_dict[newData.data.firstTeam.teamId];
  let team2 = combined_dict[newData.data.secondTeam.teamId];
  let part = newData.data.part;

  let newType = part === 3 ? 15 : 14;

  let prompt = newsPromptsTemaplates.find(t => t.new_type === newType).prompt;
  prompt = prompt.replace(/{{\s*season_year\s*}}/g, seasonYear)
    .replace(/{{\s*part\s*}}/g, part)
    .replace(/{{\s*driver1\s*}}/g, driver1)
    .replace(/{{\s*driver2\s*}}/g, driver2)
    .replace(/{{\s*team1\s*}}/g, team1)
    .replace(/{{\s*team2\s*}}/g, team2);

  const command = new Command("fullChampionshipDetailsRequest", {
    season: seasonYear,
  });

  let resp;

  try {
    resp = await command.promiseExecute();
  }
  catch (err) {
    console.error("Error fetching full championship details:", err);
    return;
  }

  const contextData = buildContextualPrompt(resp.content, { seasonYear });

  const carPerformanceStart = Object.entries(resp.content.carsPerformance[0])
    .sort((a, b) => b[1] - a[1])
    .map(([team, value]) => `${team}: ${value.toFixed(2)}`)
    .join("\n");

  const carPerformanceEnd = Object.entries(resp.content.carsPerformance[resp.content.carsPerformance.length - 1])
    .sort((a, b) => b[1] - a[1])
    .map(([team, value]) => `${team}: ${value.toFixed(2)}`)
    .join("\n");

  prompt += `\n\nThe performance of each car is measured on a scale from 0 to 100, where 100 represents the ideal possible performance. A higher value indicates a better-performing car. The performance values should be taken with a grain of salt, as they are estimates, but they are very important to understand drivers and teams performance. Never ever mention the numbers given as they are only an estimate rather than an absolute truth and are only there to put into numbers the performance of each car. You can mention if a car is performing well or poorly, or how has it evolved but never give the exact numbers.\n`;

  prompt += `\n\nHere is the performance of each car at the start of the season:\n${carPerformanceStart}`;
  prompt += `\n\nHere is the performance of each car at the latest race:\n${carPerformanceEnd}`;

  return {
    instruction: prompt,
    context: contextData
  };
}


async function askGenAI(messages, opts = {}) {
  const response = await apiFetch("/api/ask-llm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      messages,
      max_tokens: opts.max_tokens || 4000
    })
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    // ignore JSON parse errors
  }

  if (!response.ok) {
    const error = new Error(data.error || "AI request failed");
    error.status = response.status;
    throw error;
  }

  return data.text;
}

newsOptionsBtn.addEventListener("click", (e) => {
  const btn = e.currentTarget;
  btn.classList.toggle("active");
  if (!btn.classList.contains('active')) {
    setOptionsContextOpen(false);
  }
});

deleteArticleBtn.addEventListener("click", async () => {
  const articleId = document.querySelector("#newsModal").getAttribute("data-article-id");
  const command = new Command("deleteNewsArticle", { articleId });
  command.promiseExecute().then(() => {
    const openedNewsItem = document.querySelector('.news-item.opened');
    if (openedNewsItem) {
      openedNewsItem.remove();
    }
    closeBtn?.click();
  });
});


copyArticleBtn.addEventListener("click", async () => {
  const titleEl = document.querySelector("#newsModalTitle");
  const articleEl = document.querySelector("#newsModal .news-article");

  if (!titleEl || !articleEl) return;

  const title = titleEl.innerText.trim();

  const turndownService = new TurndownService({
    headingStyle: "atx",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
  });

  const articleMarkdown = turndownService.turndown(articleEl.innerHTML);

  const finalText = `# ${title}\n\n${articleMarkdown}`;

  await navigator.clipboard.writeText(finalText);
});

function createEditFooterButtons(articleEl) {
  const buttonsWrapper = closeBtn?.parentElement;
  if (!buttonsWrapper) return;

  closeBtn.classList.add('d-none');

  saveArticleBtn = document.createElement('button');
  saveArticleBtn.type = 'button';
  saveArticleBtn.classList.add('confirm-modal');
  saveArticleBtn.textContent = 'Save';

  cancelArticleBtn = document.createElement('button');
  cancelArticleBtn.type = 'button';
  cancelArticleBtn.classList.add('close-modal');
  cancelArticleBtn.textContent = 'Cancel';

  buttonsWrapper.appendChild(cancelArticleBtn);
  buttonsWrapper.appendChild(saveArticleBtn);


  cancelArticleBtn.addEventListener('click', () => exitArticleEditMode());

  saveArticleBtn.addEventListener('click', async () => {
    if (!editTextarea || !editTitleInput) return;

    const markdownText = editTextarea.value.trim();
    const newTitle = editTitleInput.value.trim();
    const parsedHtml = marked.parse(markdownText);
    const safeHtml = DOMPurify.sanitize(parsedHtml);
    const modalTitle = document.querySelector('#newsModal .modal-title');

    articleEl.innerHTML = safeHtml;

    if (modalTitle && newTitle) {
      modalTitle.textContent = newTitle;
    }

    if (currentModalNews) {
      if (newTitle) {
        currentModalNews.title = newTitle;
      }
      currentModalNews.text = markdownText;

      new Command("updateNews", {
        stableKey: currentModalNews.id ?? computeStableKey(currentModalNews),
        patch: { text: markdownText, title: newTitle || currentModalNews.title }
      }).execute();

      const openedNewsTitle = document.querySelector('.news-item.opened .news-title');
      if (openedNewsTitle && newTitle) {
        openedNewsTitle.textContent = newTitle;
      }
    }
    else {
      new Command("updateNews", {
        stableKey: computeStableKey({ title: newTitle, date: null }),
        patch: { text: markdownText, title: newTitle }
      }).execute();
    }

    exitArticleEditMode({ restoreOriginal: false });
    originalArticleHTML = articleEl.innerHTML;
  });
}

function startArticleEditMode() {
  if (isEditingArticle) return;

  const articleEl = document.querySelector("#newsModal .news-article");
  if (!articleEl || !currentModalNews) return;

  newsOptionsBtn?.classList.remove('active');

  const turndownService = new TurndownService({
    headingStyle: "atx",
    bulletListMarker: "-",
    codeBlockStyle: "fenced",
  });

  const markdownText = turndownService.turndown(
    articleEl.innerHTML || currentModalNews.text || ''
  );

  const modalTitle = document.querySelector('#newsModal .modal-title');
  const currentTitle = modalTitle?.textContent?.trim() || currentModalNews.title || '';
  originalTitleText = currentTitle;

  originalArticleHTML = articleEl.innerHTML;
  articleEl.innerHTML = '';

  const actualTitle = document.querySelector("#newsModalTitle");
  editTitleInput = document.createElement('textarea');
  editTitleInput.rows = 1;
  editTitleInput.classList.add('news-edit-title');
  editTitleInput.value = currentTitle;
  actualTitle.innerHTML = '';
  actualTitle.appendChild(editTitleInput);

  //get width of newsModal .modal-header
  const modalHeader = document.querySelector('#newsModal .modal-header');
  if (modalHeader) {
    editTitleInput.style.maxWidth = (modalHeader.clientWidth - 60) + 'px';
  }

  editTextarea = document.createElement('textarea');
  editTextarea.classList.add('news-edit-textarea');
  editTextarea.value = markdownText;

  articleEl.appendChild(editTextarea);

  isEditingArticle = true;

  createEditFooterButtons(articleEl);
}

editArticleBtn?.addEventListener("click", startArticleEditMode);


function buildEmergencyOverlay() {
  const overlayDiv = document.createElement('div');
  overlayDiv.classList.add('breaking-news-overlay', 'bold-font');

  const breakingSpan = document.createElement('span');
  breakingSpan.classList.add('breaking-news-breaking');
  breakingSpan.innerText = 'BREAKING';
  overlayDiv.appendChild(breakingSpan);

  const newsSpan = document.createElement('span');
  newsSpan.classList.add('breaking-news-news');
  newsSpan.innerText = 'NEWS';
  overlayDiv.appendChild(newsSpan);

  const bar = document.createElement('div');
  bar.classList.add('breaking-news-bar');
  overlayDiv.appendChild(bar);

  document.body.appendChild(overlayDiv);
  return overlayDiv;
}

function addEmergencyOverlay(imageContainer) {
  if (!imageContainer.querySelector('.breaking-news-overlay')) {
    imageContainer.prepend(buildEmergencyOverlay());
  }
}

function manage_overlay(imageContainer, overlay, data, image) {
  let overlayDiv = null;
  const teamColorForId = (teamId, fallback = '#ffffff') => {
    const candidate = Number.parseInt(teamId, 10);
    return colors_dict?.[`${candidate}0`] ?? fallback;
  };

  const buildCenteredOverlay = ({ overlayClass, title, subtitle, borderColor, subtitleClass } = {}) => {
    const centeredOverlay = document.createElement('div');
    centeredOverlay.classList.add('news-centered-overlay');
    if (overlayClass) centeredOverlay.classList.add(overlayClass);

    const blockDiv = document.createElement('div');
    blockDiv.classList.add('news-centered-block');
    if (borderColor) blockDiv.style.borderBottomColor = borderColor;

    const titleDiv = document.createElement('div');
    titleDiv.classList.add('news-centered-title');
    titleDiv.innerText = title ?? '';

    const subtitleDiv = document.createElement('div');
    subtitleDiv.classList.add('news-centered-subtitle');
    if (subtitleClass) subtitleDiv.classList.add(subtitleClass);
    subtitleDiv.innerText = subtitle ?? '';

    blockDiv.appendChild(titleDiv);
    if (subtitleDiv.innerText) blockDiv.appendChild(subtitleDiv);
    centeredOverlay.appendChild(blockDiv);

    return centeredOverlay;
  };

  const pickRandom = (arr) => {
    if (!Array.isArray(arr) || arr.length === 0) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  };
  const pickUnique = (arr, count) => {
    const list = Array.isArray(arr) ? [...arr] : [];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list.slice(0, Math.max(0, count));
  };

  if (overlay === "race-overlay" || overlay === "quali-overlay") {
    overlayDiv = document.createElement('div');
    overlayDiv.classList.add('race-overlay');

    const first = document.createElement('div');
    const firstTeam = document.createElement('div');
    firstTeam.classList.add('position-team', 'firstpos');
    firstTeam.innerText = combined_dict[data.firstTeam];
    let borderClass = team_dict[data.firstTeam] + "border-top";
    first.classList.add('position', 'firstpos', borderClass);
    let numberSpan = document.createElement("span");
    numberSpan.className = "new-number";
    numberSpan.textContent = "1.";

    //take only the lastname if there are multiple names
    let textNode = document.createTextNode(` ${data.first.split(" ").pop()}`);

    first.appendChild(numberSpan);
    first.appendChild(textNode);

    const second = document.createElement('div');
    const secondTeam = document.createElement('div');
    secondTeam.classList.add('position-team');
    secondTeam.innerText = combined_dict[data.secondTeam];
    borderClass = team_dict[data.secondTeam] + "border-top";
    second.classList.add('position', borderClass);
    numberSpan = document.createElement("span");
    numberSpan.className = "new-number";
    numberSpan.textContent = "2.";

    textNode = document.createTextNode(` ${data.second.split(" ").pop()}`);

    second.appendChild(numberSpan);
    second.appendChild(textNode);

    const third = document.createElement('div');
    const thirdTeam = document.createElement('div');
    thirdTeam.classList.add('position-team');
    thirdTeam.innerText = combined_dict[data.thirdTeam];
    borderClass = team_dict[data.thirdTeam] + "border-top";
    third.classList.add('position', borderClass);
    numberSpan = document.createElement("span");
    numberSpan.className = "new-number";
    numberSpan.textContent = "3.";

    textNode = document.createTextNode(` ${data.third.split(" ").pop()}`);

    third.appendChild(numberSpan);
    third.appendChild(textNode);

    const sessionDiv = document.createElement('div');
    sessionDiv.classList.add('session');
    sessionDiv.innerText = overlay === "race-overlay" ? "Race" : "Qualifying";

    overlayDiv.appendChild(sessionDiv);
    overlayDiv.appendChild(first);
    overlayDiv.appendChild(firstTeam);
    overlayDiv.appendChild(second);
    overlayDiv.appendChild(secondTeam);
    overlayDiv.appendChild(third);
    overlayDiv.appendChild(thirdTeam);
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "reaction-overlay") {
    overlayDiv = document.createElement('div');
    overlayDiv.classList.add('reaction-overlay');

    const candidateTeamId = Number.parseInt(data?.driverTeamIdInTitle, 10);
    const teamId = candidateTeamId >= 1 && candidateTeamId <= 10
      ? candidateTeamId
      : (Math.floor(Math.random() * 10) + 1);

    const teamColor = colors_dict?.[`${teamId}0`] ?? '#ffffff';

    const titleDiv = document.createElement('div');
    titleDiv.classList.add('reaction-title');
    titleDiv.style.borderBottomColor = teamColor;

    const titleTextDiv = document.createElement('div');
    titleTextDiv.classList.add('reaction-title-text');
    titleTextDiv.innerText = 'POST RACE REACTIONS';

    const raceNameDiv = document.createElement('div');
    const raceGP = countries_data?.[races_names?.[data?.trackId]]?.adjective ?? 'Unknown GP';
    raceNameDiv.classList.add('reaction-race-name');
    raceNameDiv.innerText = `${data?.seasonYear ?? ''} ${raceGP} GP`.trim();

    titleDiv.appendChild(titleTextDiv);
    titleDiv.appendChild(raceNameDiv);

    overlayDiv.appendChild(titleDiv);
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "fake-transfer-overlay") {
    const driver = data?.drivers?.[0];
    const driverName = driver?.name ?? '';
    const teamName = driver?.team ?? 'their current team';
    const teamId = driver?.teamId;

    const phrases = [
      `Could be leaving ${teamName}`,
      `Rumours of a departure from ${teamName}`,
      `Exit talks at ${teamName}`,
      `A possible move away from ${teamName}`,
      `${teamName} future uncertain`,
      `Departure from ${teamName} speculated`,
      `Linked with a move away from ${teamName}`,
      `Considering options beyond ${teamName}`,
      `In talks to leave ${teamName}`,
      `His manager weighing up options beyond ${teamName}`
    ];

    const borderColor = teamColorForId(teamId, '#ffffff');
    overlayDiv = buildCenteredOverlay({
      overlayClass: 'fake-transfer-overlay',
      title: driverName,
      subtitle: pickRandom(phrases),
      borderColor
    });
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "silly-season-overlay") {
    const drivers = Array.isArray(data?.drivers) ? data.drivers : [];
    const surnames = drivers
      .map(d => (typeof d?.name === 'string' ? d.name.trim().split(/\s+/).pop() : ''))
      .filter(Boolean);

    const shown = pickUnique(surnames, 3);
    const subtitle = shown.length ? shown.join(' • ') : '';

    const candidateTeamId = drivers.find(d => d?.teamId != null)?.teamId;
    const borderColor = teamColorForId(candidateTeamId ?? (Math.floor(Math.random() * 10) + 1), '#ffffff');

    overlayDiv = buildCenteredOverlay({
      overlayClass: 'silly-season-overlay',
      title: 'SILLY SEASON',
      subtitle,
      subtitleClass: 'silly-season-names',
      borderColor
    });
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "contract-renewal-overlay") {
    const driverName = data?.driver1 ?? '';
    const teamName = data?.team1 ?? '';
    const teamId = data?.team1Id;

    const phrases = [
      `Stays with ${teamName}`,
      `Renews with ${teamName}`,
      `Extends deal at ${teamName}`,
      `Signs a new contract with ${teamName}`,
      `Commits future to ${teamName}`
    ];

    const borderColor = teamColorForId(teamId, '#ffffff');
    overlayDiv = buildCenteredOverlay({
      overlayClass: 'contract-renewal-overlay',
      title: driverName,
      subtitle: pickRandom(phrases.filter(p => !p.endsWith(' ') && p.trim())),
      borderColor
    });
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "massive-exit-overlay") {
    const driverName = data?.driver1 ?? '';
    const teamName = data?.team1 ?? '';
    const teamId = data?.team1Id;

    const headlines = [
      'CONFIRMED BREAKING',
      'BREAKING CONFIRMED',
      'OFFICIAL BREAKING',
      'CONFIRMED BREAKING',
      'OFFICIAL ANNOUNCEMENT',
      "HERE WE GO",
      "IT'S OFFICIAL",
      "EXCLUUSIVE BREAKING",
      "BREAKING NEWS",
    ];

    const borderColor = teamColorForId(teamId, '#ffffff');
    overlayDiv = buildCenteredOverlay({
      overlayClass: 'massive-exit-overlay',
      title: pickRandom(headlines),
      subtitle: `${driverName} leaving ${teamName}`.trim(),
      borderColor
    });
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "massive-signing-overlay") {
    const driverName = data?.driver1 ?? '';
    const teamName = data?.team2 ?? '';
    const teamId = data?.team2Id;

    const headlines = [
      'CONFIRMED BREAKING',
      'BREAKING CONFIRMED',
      'OFFICIAL BREAKING',
      'CONFIRMED BREAKING',
      'OFFICIAL ANNOUNCEMENT',
      "HERE WE GO",
      "IT'S OFFICIAL",
      "EXCLUUSIVE BREAKING",
      "BREAKING NEWS"
    ];

    const borderColor = teamColorForId(teamId, '#ffffff');
    overlayDiv = buildCenteredOverlay({
      overlayClass: 'massive-signing-overlay',
      title: pickRandom(headlines),
      subtitle: `${driverName} signing with ${teamName}`.trim(),
      borderColor
    });
    imageContainer.appendChild(overlayDiv);
  }
  else if (overlay === "driver-comparison-overlay") {
    const teamId = data.teamId;
    overlayDiv = document.createElement('div');
    overlayDiv.classList.add('driver-comparison-overlay');
    const teamColor = colors_dict[teamId + "0"] ?? '#000000';

    let contrastColor;
    if (lightColors.includes(teamColor)) {
      contrastColor = "#272727";
    } else {
      contrastColor = "#eeeef1";
    }

    let gradientColor = `color-mix(in srgb, ${teamColor} 30%, ${contrastColor})`;



    const rareLogosTeams = [5, 8, 9];
    if (rareLogosTeams.includes(teamId)) {

      overlayDiv.style.background = `linear-gradient(to top right,
          ${gradientColor} 0%,
          ${teamColor} 25%,
          ${teamColor} 75%,
          ${gradientColor} 100%)`;
      const textDiv = document.createElement('div');
      textDiv.classList.add('new-team-text', 'bold-font');
      if (lightColors.indexOf(teamColor) !== -1) {
        textDiv.style.color = "#272727";
      }
      else {
        textDiv.style.color = '#eeeef1';
      }
      const teamName = document.createElement('div');
      teamName.classList.add('new-team-name');
      teamName.innerText = combined_dict[teamId];
      const driversDiv = document.createElement('div');
      driversDiv.classList.add('new-drivers-names');
      driversDiv.innerHTML = `${data.drivers[0].name} <span class="new-vs">vs</span> ${data.drivers[1].name}`;
      textDiv.appendChild(teamName);
      textDiv.appendChild(driversDiv);
      driversDiv.querySelector(".new-vs").style.backgroundColor = teamColor;
      overlayDiv.appendChild(textDiv);
    }
    else {
      overlayDiv.style.background = teamColor;
      let value = logos_disc[teamId];
      if ((teamId === 2 || teamId === 6) && !getCustomTeamLogo(teamId)) {
        value = value.replace(".png", "2.png");
      }

      const logoImg = document.createElement('img');

      logoImg.src = value ?? '';
      logoImg.dataset.src = value ?? '';

      logoImg.classList.add('new-team-logo');
      overlayDiv.appendChild(logoImg);

    }

    imageContainer.appendChild(overlayDiv);


  }

  try {
    const url =
      (image instanceof HTMLImageElement)
        ? (image.currentSrc || image.src)
        : (typeof image === 'string' ? image : null);

    if (!url) {
      addEmergencyOverlay(imageContainer);
      return;
    }
    const probe = new Image();
    probe.onload = () => { /* ok, no hacemos nada */ };
    probe.onerror = () => { addEmergencyOverlay(imageContainer); };
    probe.src = url;
  } catch {
    console.warn('Image probe failed unexpectedly');
  }
}

function getOrdinalSuffix(n) {
  let j = n % 10, k = n % 100;
  if (j == 1 && k != 11) {
    return n + "st";
  }
  if (j == 2 && k != 12) {
    return n + "nd";
  }
  if (j == 3 && k != 13) {
    return n + "rd";
  }
  return n + "th";
}

setupNewsLanguageDropdown();

document.querySelectorAll('#newsTypeMenu .redesigned-dropdown-item').forEach(item => {
  item.addEventListener('click', function (e) {
    e.preventDefault();
    e.stopPropagation();

    item.classList.toggle('inactive');

    // sincroniza el icono
    item.querySelector('i').classList.toggle('unactive', item.classList.contains('inactive'));

    const type = item.dataset.value;
    const hide = item.classList.contains('inactive');

    document.querySelectorAll(`.news-item[data-type="${type}"]`).forEach(n => {
      n.style.display = hide ? 'none' : '';
    });
  });
});

document.querySelector("#reloadNews").addEventListener("click", async () => {
  const newsGrid = document.querySelector(".news-grid");
  newsGrid.innerHTML = '';

  const command = new Command("deleteNews");
  command.execute();

  generateNews();
});

const CUSTOM_NEWS_TYPE_DEFS = Object.entries(CUSTOM_NEWS_TYPE_META).map(([value, meta]) => ({
  value,
  label: meta.label,
  group: meta.group || "normal"
}));

let customNewsModal = null;
let customNewsOptionsCache = null;

function setCustomNewsError(msg) {
  if (!customNewsError) return;
  if (msg) {
    customNewsError.textContent = msg;
    customNewsError.classList.remove('custom-news-hidden');
  } else {
    customNewsError.textContent = '';
    customNewsError.classList.add('custom-news-hidden');
  }
}

function getCustomNewsTitlePlaceholder(type = getCustomNewsSelectedType()) {
  return type === "custom_new" ? "Write the article title" : "Automatic / default title";
}

function getCustomNewsImageSrc(imageFile) {
  return imageFile ? `../assets/images/news/${imageFile}` : "";
}

function toIsoDate(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return d.toISOString().slice(0, 10);
}

function setRedesignedDropdownOpen(dropdown, isOpen) {
  if (!dropdown) return;
  dropdown.classList.toggle("open", !!isOpen);
  dropdown.setAttribute("aria-expanded", isOpen ? "true" : "false");
}

function bindRedesignedDropdownToggle(dropdown) {
  if (!dropdown || dropdown._customDropdownBound) return;
  dropdown._customDropdownBound = true;

  dropdown.addEventListener("click", function (e) {
    if (dropdown.disabled) return;
    e.stopPropagation();

    document.querySelectorAll(".redesigned-dropdown.open").forEach(openDropdown => {
      if (openDropdown !== dropdown) {
        setRedesignedDropdownOpen(openDropdown, false);
      }
    });

    setRedesignedDropdownOpen(dropdown, !dropdown.classList.contains("open"));
  });
}

function getDropdownLabelSpan(buttonEl) {
  return buttonEl?.querySelector(".dropdown-label") || buttonEl?.querySelector("span") || null;
}

function setRedesignedDropdownSelection(buttonEl, menuEl, value, label) {
  if (!buttonEl) return;
  buttonEl.dataset.value = value == null ? "" : String(value);

  const span = getDropdownLabelSpan(buttonEl);
  if (span) span.textContent = label != null ? String(label) : "";

  if (menuEl) {
    menuEl.querySelectorAll(".redesigned-dropdown-item").forEach(item => {
      const isSelected = item.dataset.value === String(value ?? "");
      item.querySelector("i")?.classList.toggle("unactive", !isSelected);
    });
  }
}

function getRedesignedDropdownValue(buttonEl) {
  const v = buttonEl?.dataset?.value;
  return v == null ? "" : String(v);
}

function getCustomNewsSelectedType() {
  return getRedesignedDropdownValue(customNewsTypeButton);
}

function populateCustomNewsTypeDropdown({
  buttonEl,
  menuEl,
  items,
  selectedValue = "",
  onSelect
} = {}) {
  if (!buttonEl || !menuEl) return;

  menuEl.replaceChildren();

  const sections = [
    { key: "normal", label: "Normal articles" },
    { key: "turning_point", label: "Turning points" },
    { key: "custom", label: "Custom article" }
  ];

  const mkSectionTitle = (label) => {
    const el = document.createElement("li");
    el.className = "custom-dropdown-section-title bold-font";
    el.textContent = label;
    return el;
  };

  const mkItem = (item) => {
    const a = document.createElement("a");
    a.className = "redesigned-dropdown-item";
    a.href = "#";
    a.dataset.value = String(item.value ?? "");

    const text = document.createElement("span");
    text.textContent = String(item.label ?? "");

    const icon = document.createElement("i");
    icon.className = "bi bi-check unactive";

    a.append(text, icon);
    a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setRedesignedDropdownSelection(buttonEl, menuEl, a.dataset.value, text.textContent);
      setRedesignedDropdownOpen(buttonEl, false);
      if (typeof onSelect === "function") onSelect(a.dataset.value);
    });

    return a;
  };

  sections.forEach(section => {
    const sectionItems = (items || []).filter(item => (item.group || "normal") === section.key);
    if (!sectionItems.length) return;

    menuEl.appendChild(mkSectionTitle(section.label));
    sectionItems.forEach(item => {
      menuEl.appendChild(mkItem(item));
    });
  });

  const selectedItem = (items || []).find(item => String(item.value ?? "") === String(selectedValue ?? ""));
  if (selectedItem) {
    setRedesignedDropdownSelection(buttonEl, menuEl, selectedItem.value, selectedItem.label);
  } else {
    setRedesignedDropdownSelection(buttonEl, menuEl, "", "Select type");
  }
}

function populateRedesignedDropdown({
  buttonEl,
  menuEl,
  items,
  getValue,
  getLabel,
  placeholderLabel = "Select...",
  includeEmpty = false,
  emptyLabel = "Select...",
  selectedValue = "",
  bindToggle = true,
  onSelect
} = {}) {
  if (!buttonEl || !menuEl) return;

  if (bindToggle) bindRedesignedDropdownToggle(buttonEl);

  const isDriverDropdownItem = (item) => {
    if (!item || typeof item !== "object") return false;
    const hasDriverId = item.driverId != null || item.id != null;
    return hasDriverId && typeof item.name === "string";
  };

  const buildDriverDropdownContent = (item, label) => {
    const wrap = document.createElement("div");
    wrap.className = "custom-news-driver-option";

    const logoTeamId = Number(item?.displayTeamId ?? item?.teamId);
    const logoSrc = logoTeamId > 0 ? logos_disc?.[logoTeamId] : null;
    if (logoSrc) {
      const logo = document.createElement("img");
      logo.className = "custom-news-driver-option-logo";
      logo.src = logoSrc;
      logo.alt = item?.displayTeamName || item?.teamName || `Team ${logoTeamId}`;
      wrap.appendChild(logo);
    }

    const text = document.createElement("span");
    text.className = "custom-news-driver-option-text";
    text.textContent = String(label ?? item?.name ?? "");
    wrap.appendChild(text);

    return wrap;
  };

  const mkItem = (value, label) => {
    const a = document.createElement("a");
    a.className = "redesigned-dropdown-item";
    a.href = "#";
    a.dataset.value = value == null ? "" : String(value);

    let text = document.createElement("span");
    text.textContent = String(label ?? "");
    const sourceItem = (items || []).find(it => String(getValue(it)) === a.dataset.value);
    if (isDriverDropdownItem(sourceItem)) {
      text = buildDriverDropdownContent(sourceItem, label);
    }

    const icon = document.createElement("i");
    icon.className = "bi bi-check unactive";

    a.appendChild(text);
    a.appendChild(icon);

    a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();

      setRedesignedDropdownSelection(buttonEl, menuEl, a.dataset.value, text.textContent);
      setRedesignedDropdownOpen(buttonEl, false);
      if (typeof onSelect === "function") onSelect(a.dataset.value);
    });

    return a;
  };

  menuEl.replaceChildren();

  if (includeEmpty) {
    menuEl.appendChild(mkItem("", emptyLabel));
  }

  (items || []).forEach(it => {
    menuEl.appendChild(mkItem(getValue(it), getLabel(it)));
  });

  const selectedStr = selectedValue == null ? "" : String(selectedValue);
  const selectedItem = Array.from(menuEl.querySelectorAll(".redesigned-dropdown-item"))
    .find(a => a.dataset.value === selectedStr);

  if (selectedItem) {
    setRedesignedDropdownSelection(buttonEl, menuEl, selectedItem.dataset.value, selectedItem.querySelector("span")?.textContent);
  } else {
    setRedesignedDropdownSelection(buttonEl, menuEl, "", placeholderLabel);
  }
}

function resolveCustomNewsTitleType(type = getCustomNewsSelectedType()) {
  if (type === "team_comparison") {
    return getRedesignedDropdownValue(document.getElementById("customNewsCompTypeButton")) === "bad" ? 11 : 12;
  }
  if (type === "season_review") {
    return Number(getRedesignedDropdownValue(document.getElementById("customNewsPartButton"))) === 3 ? 15 : 14;
  }
  return CUSTOM_NEWS_TYPE_META[type]?.titleType ?? null;
}

function getCustomNewsTitleTemplates(type = getCustomNewsSelectedType()) {
  const meta = CUSTOM_NEWS_TYPE_META[type];
  const titleType = resolveCustomNewsTitleType(type);
  if (!meta || titleType == null) return [];

  if (meta.turningPoint) {
    const entry = turningPointTitleTemplates.find(t => t.new_type === titleType);
    return Array.isArray(entry?.turning_titles) ? entry.turning_titles : [];
  }

  const entry = newsTitleTemplates.find(t => t.new_type === titleType);
  return Array.isArray(entry?.titles) ? entry.titles : [];
}

function refreshCustomNewsTitleTemplates() {
  if (!customNewsTemplateButton || !customNewsTemplateMenu) return;

  const type = getCustomNewsSelectedType();
  const templates = getCustomNewsTitleTemplates(type);
  if (type === "custom_new") {
    customNewsTemplateWrap?.classList.add("custom-news-hidden");
    customNewsTitleInput?.classList.remove("custom-news-hidden");
    if (customNewsTitleInput) {
      customNewsTitleInput.placeholder = getCustomNewsTitlePlaceholder(type);
    }
    return;
  }

  customNewsTemplateWrap?.classList.remove("custom-news-hidden");
  customNewsTitleInput?.classList.add("custom-news-hidden");
  if (customNewsTitleInput) customNewsTitleInput.value = "";

  customNewsTemplateButton.disabled = false;

  populateRedesignedDropdown({
    buttonEl: customNewsTemplateButton,
    menuEl: customNewsTemplateMenu,
    items: templates.map((template, index) => ({ value: String(index), label: template })),
    getValue: item => item.value,
    getLabel: item => item.label,
    placeholderLabel: "Automatic / default title",
    includeEmpty: true,
    emptyLabel: "Automatic / default title",
    selectedValue: getRedesignedDropdownValue(customNewsTemplateButton),
    bindToggle: false
  });

}

function updateCustomNewsImagePreview() {
  const imageFile = document.getElementById("customNewsImageValue")?.value || "";
  document.querySelectorAll(".custom-news-image-card").forEach(card => {
    card.classList.toggle("selected", card.dataset.value === imageFile);
  });
}

function bindCustomNewsLiveRefresh() {
  if (!customNewsModalEl || customNewsModalEl.dataset.customNewsRefreshBound === "1") return;
  customNewsModalEl.dataset.customNewsRefreshBound = "1";

  const refreshAll = () => {
    refreshCustomNewsTitleTemplates();
    updateCustomNewsImagePreview();
  };

  customNewsModalEl.addEventListener("input", refreshAll);
  customNewsModalEl.addEventListener("change", refreshAll);
  customNewsModalEl.addEventListener("click", (e) => {
    if (e.target.closest(".redesigned-dropdown-item")) {
      setTimeout(refreshAll, 0);
    }
  });
}

async function loadCustomNewsOptions() {
  if (customNewsOptionsCache) return customNewsOptionsCache;
  const resp = await new Command("getCustomNewsOptions", {}).promiseExecute();
  customNewsOptionsCache = resp.content || null;
  return customNewsOptionsCache;
}

function renderCustomNewsParams(type, options) {
  if (!customNewsParams) return;

  const teams = options?.teams || [];
  const races = options?.races || [];
  const rawOfficialDrivers = options?.drivers || [];
  const rawAllDrivers = options?.allDrivers?.length ? options.allDrivers : rawOfficialDrivers;
  const engines = options?.engines || [];
  const isF1TeamId = (teamId) => (teamId >= 1 && teamId <= 10) || teamId === 32;
  const isJuniorTeamId = (teamId) => teamId >= 11 && teamId <= 31;
  const normalizeDriverOption = (driver) => {
    const driverId = Number(driver?.id ?? driver?.driverId);
    const teamId = Number(driver?.teamId);
    const resolvedTeamId = teamId > 0 ? teamId : null;
    const resolvedTeamName = resolvedTeamId
      ? (combined_dict[resolvedTeamId] || driver?.teamName || `Team ${resolvedTeamId}`)
      : (driver?.teamName || "Free Agent");
    return {
      ...driver,
      id: driverId,
      driverId: driver?.driverId != null ? Number(driver.driverId) : driverId,
      teamId: resolvedTeamId,
      displayTeamId: resolvedTeamId,
      teamName: resolvedTeamName,
      displayTeamName: resolvedTeamName
    };
  };
  const getDriverPriority = (driver, preferredOfficialIds = new Set()) => {
    const driverId = Number(driver?.id ?? driver?.driverId);
    const teamId = Number(driver?.teamId ?? driver?.displayTeamId);
    if (preferredOfficialIds.has(driverId) && isF1TeamId(teamId)) return 4;
    if (isF1TeamId(teamId)) return 3;
    if (isJuniorTeamId(teamId)) return 2;
    if (teamId > 0) return 1;
    return 0;
  };
  const dedupeDriverOptions = (list, preferredOfficialIds = new Set()) => {
    const byId = new Map();
    const orderedIds = [];

    (Array.isArray(list) ? list : []).forEach((driver) => {
      const normalized = normalizeDriverOption(driver);
      const driverId = Number(normalized?.id);
      if (!(driverId > 0)) return;

      if (!byId.has(driverId)) {
        byId.set(driverId, normalized);
        orderedIds.push(driverId);
        return;
      }

      const current = byId.get(driverId);
      const currentPriority = getDriverPriority(current, preferredOfficialIds);
      const nextPriority = getDriverPriority(normalized, preferredOfficialIds);
      if (nextPriority > currentPriority || (nextPriority === currentPriority && current?.teamId == null && normalized?.teamId != null)) {
        byId.set(driverId, normalized);
      }
    });

    return orderedIds.map((driverId) => byId.get(driverId)).filter(Boolean);
  };

  const dedupedOfficialDrivers = dedupeDriverOptions(rawOfficialDrivers);
  const officialDriverIds = new Set(dedupedOfficialDrivers.map(driver => Number(driver?.id)).filter(id => id > 0));
  const allDrivers = dedupeDriverOptions(rawAllDrivers, officialDriverIds);
  const driversById = new Map(allDrivers.map(driver => [Number(driver?.id), driver]));
  const officialDrivers = dedupedOfficialDrivers.map(driver => driversById.get(Number(driver?.id)) || driver);
  const drivers = officialDrivers;
  const f1OfficialDrivers = officialDrivers.filter(driver => isF1TeamId(Number(driver?.teamId)));
  const nonOfficialDrivers = allDrivers.filter(driver => !officialDriverIds.has(Number(driver?.id)));
  const completedRaces = races.filter(race => Number(race?.state) === 2);

  customNewsParams.replaceChildren();

  const createEl = (tag, className) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    return el;
  };

  const makeLabel = (_targetId, text) => {
    const label = createEl("span", "custom-news-label bold-font");
    label.textContent = text;
    return label;
  };

  const makeRow = () => createEl("div", "custom-news-row");
  const makeCol = (width = "full") => {
    const col = createEl("div", "custom-news-stack");
    const span = width === "quarter" ? 3 : width === "third" ? 4 : width === "half" ? 6 : 12;
    col.dataset.span = String(span);
    return col;
  };

  const makeInput = ({ id, type = "text", placeholder = "", min = null, max = null, step = null, value = null } = {}) => {
    const input = createEl("input", "custom-news-input");
    input.id = id;
    input.type = type;
    if (placeholder) input.placeholder = placeholder;
    if (min != null) input.min = String(min);
    if (max != null) input.max = String(max);
    if (step != null) input.step = String(step);
    if (value != null) input.value = String(value);
    return input;
  };

  const makeTextarea = ({ id, placeholder = "" } = {}) => {
    const textarea = createEl("textarea", "custom-news-input");
    textarea.id = id;
    textarea.placeholder = placeholder;
    return textarea;
  };

  const makeInfo = (text) => {
    const info = createEl("div", "custom-news-info");
    info.textContent = text;
    return info;
  };

  const makeHint = (text) => {
    const hint = createEl("div", "custom-news-help");
    hint.textContent = text;
    return hint;
  };

  const makeSwitch = ({ id, label, checked = false } = {}) => {
    const wrap = createEl("div", "form-check form-switch custom-news-switch");
    const input = document.createElement("input");
    input.className = "form-check-input custom-toggle";
    input.type = "checkbox";
    input.role = "switch";
    input.id = id;
    input.checked = !!checked;

    const labelEl = document.createElement("label");
    labelEl.className = "form-check-label";
    labelEl.htmlFor = id;
    labelEl.textContent = label;

    wrap.append(input, labelEl);
    return { wrap, input, labelEl };
  };

  const makeCheckbox = ({ id, label, checked = false } = {}) => {
    const wrap = createEl("label", "custom-news-checkbox");
    wrap.htmlFor = id;

    const input = document.createElement("input");
    input.className = "form-check-input";
    input.type = "checkbox";
    input.id = id;
    input.checked = !!checked;

    const text = createEl("span", "custom-news-checkbox-label");
    text.textContent = label;

    wrap.append(input, text);
    return { wrap, input, text };
  };

  const clampNumber = (value, min = null, max = null) => {
    let nextValue = Number(value);
    if (Number.isNaN(nextValue)) nextValue = 0;
    if (min != null) nextValue = Math.max(Number(min), nextValue);
    if (max != null) nextValue = Math.min(Number(max), nextValue);
    return nextValue;
  };

  const formatNumberValue = (value, step = 1) => {
    const decimals = (String(step).split(".")[1] || "").length;
    const numericValue = Number(value) || 0;
    return decimals > 0 ? numericValue.toFixed(decimals) : String(Math.round(numericValue));
  };

  const makeNumberControl = ({ id, value = 0, min = null, max = null, step = 1, placeholder = "" } = {}) => {
    const wrap = createEl("div", "custom-news-number-control");

    const minus = document.createElement("button");
    minus.type = "button";
    minus.className = "bi bi-dash new-augment-button custom-news-step-button";

    const input = makeInput({ id, type: "number", placeholder, min, max, step });
    input.classList.add("custom-news-number-input");
    input.value = formatNumberValue(clampNumber(value, min, max), step);

    const plus = document.createElement("button");
    plus.type = "button";
    plus.className = "bi bi-plus new-augment-button custom-news-step-button";

    const applyDelta = (delta) => {
      const currentValue = input.value === "" ? 0 : Number(input.value);
      const nextValue = clampNumber((Number.isNaN(currentValue) ? 0 : currentValue) + delta, min, max);
      input.value = formatNumberValue(nextValue, step);
      input.dispatchEvent(new Event("change", { bubbles: true }));
    };

    minus.addEventListener("click", () => {
      if (input.disabled) return;
      applyDelta(-step);
    });
    plus.addEventListener("click", () => {
      if (input.disabled) return;
      applyDelta(step);
    });
    input.addEventListener("change", () => {
      if (input.value === "") return;
      input.value = formatNumberValue(clampNumber(input.value, min, max), step);
    });

    const setDisabled = (disabled) => {
      input.disabled = !!disabled;
      wrap.classList.toggle("disabled", !!disabled);
      minus.disabled = !!disabled;
      plus.disabled = !!disabled;
    };

    wrap.append(minus, input, plus);
    return { wrap, input, setDisabled };
  };

  const makeDropdown = ({ buttonId, menuId, placeholder }) => {
    const wrap = createEl("div", "dropdown-global");

    const button = createEl("button", "redesigned-dropdown bold-font");
    button.type = "button";
    button.id = buttonId;
    button.setAttribute("aria-haspopup", "true");
    button.setAttribute("aria-expanded", "false");
    button.dataset.value = "";

    const labelSpan = createEl("span", "dropdown-label");
    labelSpan.textContent = placeholder;

    const chevron = createEl("i", "redesigned-chevron");

    button.append(labelSpan, chevron);

    const menu = createEl("ul", "redesigned-dropdown-menu");
    menu.id = menuId;
    menu.style.fontFamily = "Formula1";

    wrap.append(button, menu);
    return { wrap, button, menu };
  };

  const teamLabel = (t) => t?.name ?? "";
  const raceLabel = (r) => `${r?.label ?? ""}${r?.state === 2 ? " (Done)" : ""}`;
  const driverLabel = (d) => `${d?.name ?? ""}`;
  const getTeamDrivers = (teamId) => officialDrivers.filter(driver => Number(driver?.teamId) === Number(teamId));
  const getDriversOutsideTeam = (teamId) => allDrivers.filter(driver => Number(driver?.teamId) !== Number(teamId));
  const getSwitchModeLabel = (checked) => checked ? "Manual values" : "Random values";
  const setDropdownDisabled = (buttonEl, disabled) => {
    if (!buttonEl) return;
    buttonEl.disabled = !!disabled;
    buttonEl.classList.toggle("disabled", !!disabled);
    if (disabled) setRedesignedDropdownOpen(buttonEl, false);
  };

  if (type === "race_result" || type === "quali_result" || type === "potential_champion" || type === "world_champion") {
    const row = makeRow();
    const col = makeCol("full");
    const { wrap } = makeDropdown({ buttonId: "customNewsRaceButton", menuId: "customNewsRaceMenu", placeholder: "Select race" });
    col.append(makeLabel("customNewsRaceButton", "Race"), wrap);
    row.append(col);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsRaceButton"),
      menuEl: document.getElementById("customNewsRaceMenu"),
      items: completedRaces,
      getValue: r => r.id,
      getLabel: raceLabel,
      placeholderLabel: "Select race",
      includeEmpty: true,
      emptyLabel: "Select race",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "race_reaction") {
    const row = makeRow();

    const raceCol = makeCol("full");
    raceCol.append(
      makeLabel("customNewsRaceButton", "Race"),
      makeDropdown({ buttonId: "customNewsRaceButton", menuId: "customNewsRaceMenu", placeholder: "Select race" }).wrap
    );

    const happyCol = makeCol("half");
    happyCol.append(
      makeLabel("customNewsHappyDriverButton", "Happy driver (optional)"),
      makeDropdown({ buttonId: "customNewsHappyDriverButton", menuId: "customNewsHappyDriverMenu", placeholder: "Random" }).wrap
    );

    const unhappyCol = makeCol("half");
    unhappyCol.append(
      makeLabel("customNewsUnhappyDriverButton", "Unhappy driver (optional)"),
      makeDropdown({ buttonId: "customNewsUnhappyDriverButton", menuId: "customNewsUnhappyDriverMenu", placeholder: "Random" }).wrap
    );

    row.append(raceCol, happyCol, unhappyCol);
    customNewsParams.append(row);

    const happyBtn = document.getElementById("customNewsHappyDriverButton");
    const happyMenu = document.getElementById("customNewsHappyDriverMenu");
    const unhappyBtn = document.getElementById("customNewsUnhappyDriverButton");
    const unhappyMenu = document.getElementById("customNewsUnhappyDriverMenu");

    const raceDriverLabel = (d) => `${d?.pos}. ${d?.name}`;

    const resetRaceReactionDrivers = () => {
      populateRedesignedDropdown({
        buttonEl: happyBtn,
        menuEl: happyMenu,
        items: [],
        getValue: d => d.driverId,
        getLabel: raceDriverLabel,
        placeholderLabel: "Random",
        includeEmpty: true,
        emptyLabel: "Random",
        selectedValue: "",
        bindToggle: true
      });
      populateRedesignedDropdown({
        buttonEl: unhappyBtn,
        menuEl: unhappyMenu,
        items: [],
        getValue: d => d.driverId,
        getLabel: raceDriverLabel,
        placeholderLabel: "Random",
        includeEmpty: true,
        emptyLabel: "Random",
        selectedValue: "",
        bindToggle: true
      });
    };

    resetRaceReactionDrivers();

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsRaceButton"),
      menuEl: document.getElementById("customNewsRaceMenu"),
      items: completedRaces,
      getValue: r => r.id,
      getLabel: raceLabel,
      placeholderLabel: "Select race",
      includeEmpty: true,
      emptyLabel: "Select race",
      selectedValue: "",
      bindToggle: true,
      onSelect: async (raceIdValue) => {
        const raceId = Number(raceIdValue);
        if (!raceId || raceId <= 0) {
          resetRaceReactionDrivers();
          return;
        }

        try {
          const resp = await new Command("customNewsRaceDrivers", { raceId }).promiseExecute();
          const list = Array.isArray(resp.content) ? resp.content : [];

          populateRedesignedDropdown({
            buttonEl: happyBtn,
            menuEl: happyMenu,
            items: list,
            getValue: d => d.driverId,
            getLabel: raceDriverLabel,
            placeholderLabel: "Random",
            includeEmpty: true,
            emptyLabel: "Random",
            selectedValue: "",
            bindToggle: true
          });
          populateRedesignedDropdown({
            buttonEl: unhappyBtn,
            menuEl: unhappyMenu,
            items: list,
            getValue: d => d.driverId,
            getLabel: raceDriverLabel,
            placeholderLabel: "Random",
            includeEmpty: true,
            emptyLabel: "Random",
            selectedValue: "",
            bindToggle: true
          });
        } catch (e) {
          console.error("Failed to load race drivers:", e);
        }
      }
    });
    return;
  }

  if (type === "fake_transfer") {
    const row = makeRow();
    const col = makeCol("full");
    col.append(
      makeLabel("customNewsDriverButton", "Driver"),
      makeDropdown({ buttonId: "customNewsDriverButton", menuId: "customNewsDriverMenu", placeholder: "Select driver" }).wrap
    );
    row.append(col);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDriverButton"),
      menuEl: document.getElementById("customNewsDriverMenu"),
      items: drivers,
      getValue: d => d.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "big_transfer" || type === "massive_exit" || type === "massive_signing") {
    const row = makeRow();

    const driverCol = makeCol("half");
    driverCol.append(
      makeLabel("customNewsDriverButton", "Driver"),
      makeDropdown({ buttonId: "customNewsDriverButton", menuId: "customNewsDriverMenu", placeholder: "Select driver" }).wrap
    );

    const fromCol = makeCol("quarter");
    fromCol.append(
      makeLabel("customNewsFromTeamButton", "From team"),
      makeDropdown({ buttonId: "customNewsFromTeamButton", menuId: "customNewsFromTeamMenu", placeholder: "Select team" }).wrap
    );

    const toCol = makeCol("quarter");
    toCol.append(
      makeLabel("customNewsToTeamButton", "To team"),
      makeDropdown({ buttonId: "customNewsToTeamButton", menuId: "customNewsToTeamMenu", placeholder: "Select team" }).wrap
    );

    const salaryCol = makeCol("half");
    salaryCol.append(
      makeLabel("customNewsSalary", "Salary (optional)"),
      makeInput({ id: "customNewsSalary", type: "number", placeholder: "e.g. 2000000", min: 0 })
    );

    const endSeasonCol = makeCol("half");
    endSeasonCol.append(
      makeLabel("customNewsEndSeason", "Contract end season (optional)"),
      makeInput({ id: "customNewsEndSeason", type: "number", placeholder: "e.g. 2028", min: 0 })
    );

    row.append(driverCol, fromCol, toCol, salaryCol, endSeasonCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDriverButton"),
      menuEl: document.getElementById("customNewsDriverMenu"),
      items: drivers,
      getValue: d => d.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsFromTeamButton"),
      menuEl: document.getElementById("customNewsFromTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsToTeamButton"),
      menuEl: document.getElementById("customNewsToTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "contract_renewal") {
    const row = makeRow();

    const driverCol = makeCol("half");
    driverCol.append(
      makeLabel("customNewsDriverButton", "Driver"),
      makeDropdown({ buttonId: "customNewsDriverButton", menuId: "customNewsDriverMenu", placeholder: "Select driver" }).wrap
    );

    const renewalCol = makeCol("quarter");
    renewalCol.append(
      makeLabel("customNewsRenewalTeamButton", "Renewal team"),
      makeDropdown({ buttonId: "customNewsRenewalTeamButton", menuId: "customNewsRenewalTeamMenu", placeholder: "Select team" }).wrap
    );

    const currentCol = makeCol("quarter");
    currentCol.append(
      makeLabel("customNewsCurrentTeamButton", "Current team"),
      makeDropdown({ buttonId: "customNewsCurrentTeamButton", menuId: "customNewsCurrentTeamMenu", placeholder: "Select team" }).wrap
    );

    const salaryCol = makeCol("half");
    salaryCol.append(
      makeLabel("customNewsSalary", "Salary (optional)"),
      makeInput({ id: "customNewsSalary", type: "number", placeholder: "e.g. 2000000", min: 0 })
    );

    const endSeasonCol = makeCol("half");
    endSeasonCol.append(
      makeLabel("customNewsEndSeason", "Contract end season (optional)"),
      makeInput({ id: "customNewsEndSeason", type: "number", placeholder: "e.g. 2028", min: 0 })
    );

    row.append(driverCol, renewalCol, currentCol, salaryCol, endSeasonCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDriverButton"),
      menuEl: document.getElementById("customNewsDriverMenu"),
      items: drivers,
      getValue: d => d.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsRenewalTeamButton"),
      menuEl: document.getElementById("customNewsRenewalTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsCurrentTeamButton"),
      menuEl: document.getElementById("customNewsCurrentTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "silly_season_rumors") {
    const row = makeRow();
    [1, 2, 3].forEach(i => {
      const driverCol = makeCol("half");
      driverCol.append(
        makeLabel(`customNewsSillyDriver${i}Button`, `Driver ${i}`),
        makeDropdown({
          buttonId: `customNewsSillyDriver${i}Button`,
          menuId: `customNewsSillyDriver${i}Menu`,
          placeholder: "Select driver"
        }).wrap
      );

      const teamCol = makeCol("half");
      teamCol.append(
        makeLabel(`customNewsSillyTeam${i}Button`, `Destination team ${i}`),
        makeDropdown({
          buttonId: `customNewsSillyTeam${i}Button`,
          menuId: `customNewsSillyTeam${i}Menu`,
          placeholder: "Select team"
        }).wrap
      );

      row.append(driverCol, teamCol);
    });

    customNewsParams.append(row);

    [1, 2, 3].forEach(i => {
      populateRedesignedDropdown({
        buttonEl: document.getElementById(`customNewsSillyDriver${i}Button`),
        menuEl: document.getElementById(`customNewsSillyDriver${i}Menu`),
        items: drivers,
        getValue: d => d.id,
        getLabel: driverLabel,
        placeholderLabel: "Select driver",
        includeEmpty: true,
        emptyLabel: "Select driver",
        selectedValue: "",
        bindToggle: true
      });
      populateRedesignedDropdown({
        buttonEl: document.getElementById(`customNewsSillyTeam${i}Button`),
        menuEl: document.getElementById(`customNewsSillyTeam${i}Menu`),
        items: teams,
        getValue: t => t.id,
        getLabel: teamLabel,
        placeholderLabel: "Select team",
        includeEmpty: true,
        emptyLabel: "Select team",
        selectedValue: "",
        bindToggle: true
      });
    });
    return;
  }

  if (type === "team_comparison") {
    const row = makeRow();

    const teamCol = makeCol("half");
    teamCol.append(
      makeLabel("customNewsTeamButton", "Team"),
      makeDropdown({ buttonId: "customNewsTeamButton", menuId: "customNewsTeamMenu", placeholder: "Select team" }).wrap
    );

    const compCol = makeCol("quarter");
    compCol.append(
      makeLabel("customNewsCompTypeButton", "Comparison"),
      makeDropdown({ buttonId: "customNewsCompTypeButton", menuId: "customNewsCompTypeMenu", placeholder: "Select" }).wrap
    );

    const dropCol = makeCol("quarter");
    dropCol.append(
      makeLabel("customNewsDrop", "Points diff (optional)"),
      makeInput({ id: "customNewsDrop", type: "number", value: 0 })
    );

    row.append(teamCol, compCol, dropCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsTeamButton"),
      menuEl: document.getElementById("customNewsTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsCompTypeButton"),
      menuEl: document.getElementById("customNewsCompTypeMenu"),
      items: [{ value: "good", label: "Good" }, { value: "bad", label: "Bad" }],
      getValue: t => t.value,
      getLabel: t => t.label,
      placeholderLabel: "Select",
      includeEmpty: false,
      selectedValue: "good",
      bindToggle: true
    });
    return;
  }

  if (type === "driver_comparison") {
    const row = makeRow();

    const teamCol = makeCol("third");
    teamCol.append(
      makeLabel("customNewsTeamButton", "Team"),
      makeDropdown({ buttonId: "customNewsTeamButton", menuId: "customNewsTeamMenu", placeholder: "Select team" }).wrap
    );

    const driver1Col = makeCol("third");
    driver1Col.append(
      makeLabel("customNewsDriver1Button", "Driver 1"),
      makeDropdown({ buttonId: "customNewsDriver1Button", menuId: "customNewsDriver1Menu", placeholder: "Select driver" }).wrap
    );

    const driver2Col = makeCol("third");
    driver2Col.append(
      makeLabel("customNewsDriver2Button", "Driver 2"),
      makeDropdown({ buttonId: "customNewsDriver2Button", menuId: "customNewsDriver2Menu", placeholder: "Select driver" }).wrap
    );

    row.append(teamCol, driver1Col, driver2Col);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsTeamButton"),
      menuEl: document.getElementById("customNewsTeamMenu"),
      items: teams,
      getValue: t => t.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDriver1Button"),
      menuEl: document.getElementById("customNewsDriver1Menu"),
      items: drivers,
      getValue: d => d.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDriver2Button"),
      menuEl: document.getElementById("customNewsDriver2Menu"),
      items: drivers,
      getValue: d => d.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "season_review") {
    const row = makeRow();
    const col = makeCol("half");
    col.append(
      makeLabel("customNewsPartButton", "Season review part"),
      makeDropdown({ buttonId: "customNewsPartButton", menuId: "customNewsPartMenu", placeholder: "Select part" }).wrap
    );
    row.append(col);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsPartButton"),
      menuEl: document.getElementById("customNewsPartMenu"),
      items: [{ value: "1", label: "Part 1" }, { value: "2", label: "Part 2" }, { value: "3", label: "Part 3" }],
      getValue: t => t.value,
      getLabel: t => t.label,
      placeholderLabel: "Select part",
      includeEmpty: false,
      selectedValue: "1",
      bindToggle: true
    });
    return;
  }

  if (type === "turning_point_technical_directive") {
    const row = makeRow();

    const componentCol = makeCol("half");
    componentCol.append(
      makeLabel("customNewsComponentButton", "Component"),
      makeDropdown({ buttonId: "customNewsComponentButton", menuId: "customNewsComponentMenu", placeholder: "Select component" }).wrap
    );

    const reasonCol = makeCol("half");
    reasonCol.append(
      makeLabel("customNewsReason", "Reason"),
      makeInput({ id: "customNewsReason", placeholder: "e.g. improve safety" })
    );

    const modeCol = makeCol("half");
    modeCol.append(
      makeLabel("customNewsEffectModeButton", "Effect style"),
      makeDropdown({ buttonId: "customNewsEffectModeButton", menuId: "customNewsEffectModeMenu", placeholder: "Select style" }).wrap
    );

    const amountCol = makeCol("quarter");
    const tdAmountControl = makeNumberControl({ id: "customNewsEffectAmount", value: 5, min: 0.5, max: 15, step: 0.5 });
    amountCol.append(
      makeLabel("customNewsEffectAmount", "Max swing(%)"),
      tdAmountControl.wrap
    );

    row.append(componentCol, reasonCol, modeCol, amountCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsComponentButton"),
      menuEl: document.getElementById("customNewsComponentMenu"),
      items: Object.entries(part_full_names)
        .filter(([id]) => ["3", "4", "5", "6", "7", "8"].includes(String(id)))
        .map(([id, label]) => ({ id, label })),
      getValue: item => item.id,
      getLabel: item => item.label,
      placeholderLabel: "Select component",
      includeEmpty: true,
      emptyLabel: "Select component",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsEffectModeButton"),
      menuEl: document.getElementById("customNewsEffectModeMenu"),
      items: [
        { value: "spread", label: "Spread grid" },
        { value: "compact", label: "Compact grid" },
        { value: "random", label: "Random" }
      ],
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select style",
      includeEmpty: false,
      selectedValue: "spread",
      bindToggle: true
    });
    return;
  }

  if (type === "turning_point_transfer") {
    const row = makeRow();

    const teamCol = makeCol("third");
    teamCol.append(
      makeLabel("customNewsTeamButton", "Team"),
      makeDropdown({ buttonId: "customNewsTeamButton", menuId: "customNewsTeamMenu", placeholder: "Select team" }).wrap
    );

    const driverOutCol = makeCol("third");
    driverOutCol.append(
      makeLabel("customNewsDriverOutButton", "Driver out"),
      makeDropdown({ buttonId: "customNewsDriverOutButton", menuId: "customNewsDriverOutMenu", placeholder: "Select driver" }).wrap
    );

    const driverInCol = makeCol("third");
    driverInCol.append(
      makeLabel("customNewsDriverInButton", "Driver in"),
      makeDropdown({ buttonId: "customNewsDriverInButton", menuId: "customNewsDriverInMenu", placeholder: "Select driver" }).wrap
    );

    const reserveCol = makeCol("half");
    reserveCol.append(
      makeLabel("customNewsReserveDriverButton", "Substitute driver for driver in"),
      makeDropdown({ buttonId: "customNewsReserveDriverButton", menuId: "customNewsReserveDriverMenu", placeholder: "No substitute" }).wrap
    );

    row.append(teamCol, driverOutCol, driverInCol, reserveCol);
    customNewsParams.append(row);

    const teamButton = document.getElementById("customNewsTeamButton");
    const driverOutButton = document.getElementById("customNewsDriverOutButton");
    const driverOutMenu = document.getElementById("customNewsDriverOutMenu");
    const driverInButton = document.getElementById("customNewsDriverInButton");
    const driverInMenu = document.getElementById("customNewsDriverInMenu");
    const reserveButton = document.getElementById("customNewsReserveDriverButton");
    const reserveMenu = document.getElementById("customNewsReserveDriverMenu");

    const syncTransferReserveDropdown = (driverInIdValue) => {
      const driverInId = Number(driverInIdValue);
      const isOfficialSeatDriver = officialDriverIds.has(driverInId);
      const reserveLabel = isOfficialSeatDriver ? "No substitute" : "Only available for drivers with an F1 seat";

      populateRedesignedDropdown({
        buttonEl: reserveButton,
        menuEl: reserveMenu,
        items: isOfficialSeatDriver ? nonOfficialDrivers : [],
        getValue: item => item.id,
        getLabel: driverLabel,
        placeholderLabel: reserveLabel,
        includeEmpty: true,
        emptyLabel: reserveLabel,
        selectedValue: isOfficialSeatDriver ? getRedesignedDropdownValue(reserveButton) : "",
        bindToggle: true
      });
      setDropdownDisabled(reserveButton, !isOfficialSeatDriver);
    };

    const syncTransferDriverDropdowns = (teamIdValue) => {
      const selectedTeamId = Number(teamIdValue);
      const selectedTeamDrivers = selectedTeamId > 0 ? getTeamDrivers(selectedTeamId) : [];
      const externalDrivers = selectedTeamId > 0 ? getDriversOutsideTeam(selectedTeamId) : [];
      const teamFirstLabel = selectedTeamId > 0 ? "Select driver" : "Select team first";

      populateRedesignedDropdown({
        buttonEl: driverOutButton,
        menuEl: driverOutMenu,
        items: selectedTeamDrivers,
        getValue: item => item.id,
        getLabel: driverLabel,
        placeholderLabel: teamFirstLabel,
        includeEmpty: true,
        emptyLabel: teamFirstLabel,
        selectedValue: getRedesignedDropdownValue(driverOutButton),
        bindToggle: true
      });
      populateRedesignedDropdown({
        buttonEl: driverInButton,
        menuEl: driverInMenu,
        items: externalDrivers,
        getValue: item => item.id,
        getLabel: driverLabel,
        placeholderLabel: teamFirstLabel,
        includeEmpty: true,
        emptyLabel: teamFirstLabel,
        selectedValue: getRedesignedDropdownValue(driverInButton),
        bindToggle: true,
        onSelect: syncTransferReserveDropdown
      });

      if (selectedTeamId > 0) {
        syncTransferReserveDropdown(getRedesignedDropdownValue(driverInButton));
      } else {
        syncTransferReserveDropdown("");
      }
    };

    populateRedesignedDropdown({
      buttonEl: teamButton,
      menuEl: document.getElementById("customNewsTeamMenu"),
      items: teams,
      getValue: item => item.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true,
      onSelect: syncTransferDriverDropdowns
    });
    syncTransferDriverDropdowns("");
    return;
  }

  if (type === "turning_point_investment") {
    const row = makeRow();

    const teamCol = makeCol("half");
    teamCol.append(
      makeLabel("customNewsTeamButton", "Team"),
      makeDropdown({ buttonId: "customNewsTeamButton", menuId: "customNewsTeamMenu", placeholder: "Select team" }).wrap
    );

    const countryCol = makeCol("half");
    countryCol.append(
      makeLabel("customNewsCountryButton", "Investor country"),
      makeDropdown({ buttonId: "customNewsCountryButton", menuId: "customNewsCountryMenu", placeholder: "Select country" }).wrap
    );

    const amountCol = makeCol("half");
    amountCol.append(
      makeLabel("customNewsInvestmentAmount", "Investment amount (millions)"),
      makeInput({ id: "customNewsInvestmentAmount", type: "number", min: 1, value: 60 })
    );

    const shareCol = makeCol("half");
    shareCol.append(
      makeLabel("customNewsInvestmentShare", "Share purchased (%)"),
      makeInput({ id: "customNewsInvestmentShare", type: "number", min: 1, value: 20 })
    );

    row.append(teamCol, countryCol, amountCol, shareCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsTeamButton"),
      menuEl: document.getElementById("customNewsTeamMenu"),
      items: teams,
      getValue: item => item.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsCountryButton"),
      menuEl: document.getElementById("customNewsCountryMenu"),
      items: CUSTOM_NEWS_INVESTMENT_COUNTRIES.map(country => ({ value: country, label: country })),
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select country",
      includeEmpty: true,
      emptyLabel: "Select country",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "turning_point_dsq") {
    const row = makeRow();

    const raceCol = makeCol("half");
    raceCol.append(
      makeLabel("customNewsRaceButton", "Race"),
      makeDropdown({ buttonId: "customNewsRaceButton", menuId: "customNewsRaceMenu", placeholder: "Select race" }).wrap
    );

    const teamCol = makeCol("half");
    teamCol.append(
      makeLabel("customNewsTeamButton", "Team"),
      makeDropdown({ buttonId: "customNewsTeamButton", menuId: "customNewsTeamMenu", placeholder: "Select team" }).wrap
    );

    const componentCol = makeCol("full");
    componentCol.append(
      makeLabel("customNewsDsqComponentButton", "Component"),
      makeDropdown({ buttonId: "customNewsDsqComponentButton", menuId: "customNewsDsqComponentMenu", placeholder: "Select component" }).wrap
    );

    row.append(raceCol, teamCol, componentCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsRaceButton"),
      menuEl: document.getElementById("customNewsRaceMenu"),
      items: completedRaces,
      getValue: item => item.id,
      getLabel: raceLabel,
      placeholderLabel: "Select race",
      includeEmpty: true,
      emptyLabel: "Select race",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsTeamButton"),
      menuEl: document.getElementById("customNewsTeamMenu"),
      items: teams,
      getValue: item => item.id,
      getLabel: teamLabel,
      placeholderLabel: "Select team",
      includeEmpty: true,
      emptyLabel: "Select team",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsDsqComponentButton"),
      menuEl: document.getElementById("customNewsDsqComponentMenu"),
      items: CUSTOM_NEWS_DSQ_COMPONENTS.map(component => ({ value: component, label: component })),
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select component",
      includeEmpty: true,
      emptyLabel: "Select component",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "turning_point_race_substitution") {
    const row = makeRow();

    const raceCol = makeCol("half");
    raceCol.append(
      makeLabel("customNewsRaceButton", "Original race"),
      makeDropdown({ buttonId: "customNewsRaceButton", menuId: "customNewsRaceMenu", placeholder: "Select race" }).wrap
    );

    const replacementCol = makeCol("half");
    replacementCol.append(
      makeLabel("customNewsReplacementTrackButton", "Replacement track"),
      makeDropdown({ buttonId: "customNewsReplacementTrackButton", menuId: "customNewsReplacementTrackMenu", placeholder: "Select track" }).wrap
    );

    const reasonCol = makeCol("half");
    reasonCol.append(
      makeLabel("customNewsReason", "Reason"),
      makeInput({ id: "customNewsReason", placeholder: "e.g. logistical challenges" })
    );

    row.append(raceCol, replacementCol, reasonCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsRaceButton"),
      menuEl: document.getElementById("customNewsRaceMenu"),
      items: races,
      getValue: item => item.id,
      getLabel: raceLabel,
      placeholderLabel: "Select race",
      includeEmpty: true,
      emptyLabel: "Select race",
      selectedValue: "",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsReplacementTrackButton"),
      menuEl: document.getElementById("customNewsReplacementTrackMenu"),
      items: races,
      getValue: item => item.trackId,
      getLabel: item => countries_data?.[item?.code]?.country || item?.label || "",
      placeholderLabel: "Select track",
      includeEmpty: true,
      emptyLabel: "Select track",
      selectedValue: "",
      bindToggle: true
    });
    return;
  }

  if (type === "turning_point_injury") {
    const row = makeRow();

    const driverCol = makeCol("half");
    driverCol.append(
      makeLabel("customNewsDriverButton", "Affected driver"),
      makeDropdown({ buttonId: "customNewsDriverButton", menuId: "customNewsDriverMenu", placeholder: "Select driver" }).wrap
    );

    const reserveCol = makeCol("half");
    reserveCol.append(
      makeLabel("customNewsReserveDriverButton", "Reserve driver (optional)"),
      makeDropdown({ buttonId: "customNewsReserveDriverButton", menuId: "customNewsReserveDriverMenu", placeholder: "No reserve driver" }).wrap
    );

    const conditionCol = makeCol("half");
    conditionCol.append(
      makeLabel("customNewsInjuryCondition", "Condition"),
      makeInput({ id: "customNewsInjuryCondition", placeholder: "e.g. a sprained wrist" })
    );

    const reasonCol = makeCol("half");
    reasonCol.append(
      makeLabel("customNewsReason", "Reason"),
      makeInput({ id: "customNewsReason", placeholder: "e.g. a training accident" })
    );

    const racesAffectedCol = makeCol("half");
    racesAffectedCol.append(
      makeLabel("customNewsRacesAffected", "Races affected"),
      makeInput({ id: "customNewsRacesAffected", type: "number", min: 1, value: 1 })
    );

    row.append(driverCol, reserveCol, conditionCol, reasonCol, racesAffectedCol);
    customNewsParams.append(row);

    const affectedDriverButton = document.getElementById("customNewsDriverButton");
    const reserveDriverButton = document.getElementById("customNewsReserveDriverButton");
    const reserveDriverMenu = document.getElementById("customNewsReserveDriverMenu");
    const syncInjuryReserveDropdown = (driverIdValue) => {
      const blockedIds = new Set([Number(driverIdValue)].filter(id => id > 0));
      const filteredDrivers = nonOfficialDrivers.filter(driver => !blockedIds.has(Number(driver?.id)));
      populateRedesignedDropdown({
        buttonEl: reserveDriverButton,
        menuEl: reserveDriverMenu,
        items: filteredDrivers,
        getValue: item => item.id,
        getLabel: driverLabel,
        placeholderLabel: "No reserve driver",
        includeEmpty: true,
        emptyLabel: "No reserve driver",
        selectedValue: getRedesignedDropdownValue(reserveDriverButton),
        bindToggle: true
      });
    };

    populateRedesignedDropdown({
      buttonEl: affectedDriverButton,
      menuEl: document.getElementById("customNewsDriverMenu"),
      items: f1OfficialDrivers,
      getValue: item => item.id,
      getLabel: driverLabel,
      placeholderLabel: "Select driver",
      includeEmpty: true,
      emptyLabel: "Select driver",
      selectedValue: "",
      bindToggle: true,
      onSelect: syncInjuryReserveDropdown
    });
    syncInjuryReserveDropdown("");
    return;
  }

  if (type === "turning_point_engine_regulation") {
    const row = makeRow();

    const changeTypeCol = makeCol("half");
    changeTypeCol.append(
      makeLabel("customNewsChangeTypeButton", "Change type"),
      makeDropdown({ buttonId: "customNewsChangeTypeButton", menuId: "customNewsChangeTypeMenu", placeholder: "Select type" }).wrap
    );

    const changeAreaCol = makeCol("half");
    changeAreaCol.append(
      makeLabel("customNewsChangeAreaButton", "Main change area"),
      makeDropdown({ buttonId: "customNewsChangeAreaButton", menuId: "customNewsChangeAreaMenu", placeholder: "Select area" }).wrap
    );

    const modeCol = makeCol("full");
    const engineModeSwitch = makeSwitch({ id: "customNewsEngineRegulationManualSwitch", label: getSwitchModeLabel(false), checked: false });
    modeCol.append(makeLabel("customNewsEngineRegulationManualSwitch", "Change mode"), engineModeSwitch.wrap);

    const infoCol = makeCol("full");
    infoCol.append(makeInfo("Set a rough percentage change per manufacturer or leave it on random."));

    row.append(changeTypeCol, changeAreaCol, modeCol, infoCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsChangeTypeButton"),
      menuEl: document.getElementById("customNewsChangeTypeMenu"),
      items: [{ value: "minor", label: "Minor" }, { value: "major", label: "Major" }],
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select type",
      includeEmpty: false,
      selectedValue: "minor",
      bindToggle: true
    });
    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsChangeAreaButton"),
      menuEl: document.getElementById("customNewsChangeAreaMenu"),
      items: CUSTOM_NEWS_ENGINE_CHANGE_AREAS.map(area => ({ value: area, label: area })),
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select area",
      includeEmpty: true,
      emptyLabel: "Select area",
      selectedValue: "",
      bindToggle: true
    });

    if (engines.length) {
      const enginesRow = makeRow();
      const engineControls = [];

      engines.forEach((engine) => {
        const engineCol = makeCol("quarter");
        engineCol.classList.add("custom-news-engine-change");
        engineCol.dataset.engineId = String(engine.id);

        const deltaInputId = `customNewsEngineDelta${engine.id}`;
        const deltaControl = makeNumberControl({ id: deltaInputId, value: 0, min: -20, max: 20, step: 0.5 });

        engineCol.append(
          makeLabel(deltaInputId, `${engine.name}`),
          makeHint("Rough change (%)"),
          deltaControl.wrap
        );

        enginesRow.append(engineCol);
        engineControls.push(deltaControl);
      });

      customNewsParams.append(enginesRow);

      const syncEngineControls = () => {
        const isManual = engineModeSwitch.input.checked;
        engineModeSwitch.labelEl.textContent = getSwitchModeLabel(isManual);
        engineControls.forEach(control => control.setDisabled(!isManual));
      };

      engineModeSwitch.input.addEventListener("change", syncEngineControls);
      syncEngineControls();
    }
    return;
  }

  if (type === "turning_point_young_drivers") {
    const row = makeRow();
    const infoCol = makeCol("full");
    infoCol.append(makeInfo("Pick two or three prospects. Approving this turning point will boost the selected drivers."));
    row.append(infoCol);

    [1, 2, 3].forEach(i => {
      const col = makeCol("third");
      col.append(
        makeLabel(`customNewsProspect${i}Button`, `Prospect ${i}${i === 3 ? " (optional)" : ""}`),
        makeDropdown({ buttonId: `customNewsProspect${i}Button`, menuId: `customNewsProspect${i}Menu`, placeholder: i === 3 ? "Optional" : "Select driver" }).wrap
      );
      row.append(col);

      populateRedesignedDropdown({
        buttonEl: document.getElementById(`customNewsProspect${i}Button`),
        menuEl: document.getElementById(`customNewsProspect${i}Menu`),
        items: officialDrivers,
        getValue: item => item.id,
        getLabel: driverLabel,
        placeholderLabel: i === 3 ? "Optional" : "Select driver",
        includeEmpty: true,
        emptyLabel: i === 3 ? "Optional" : "Select driver",
        selectedValue: "",
        bindToggle: true
      });
    });

    customNewsParams.append(row);
    return;
  }

  if (type === "turning_point_aduo") {
    const row = makeRow();
    const quarterCol = makeCol("half");
    quarterCol.append(
      makeLabel("customNewsAduoQuarterButton", "ADUO quarter"),
      makeDropdown({ buttonId: "customNewsAduoQuarterButton", menuId: "customNewsAduoQuarterMenu", placeholder: "Select quarter" }).wrap
    );
    const modeCol = makeCol("half");
    const aduoModeSwitch = makeSwitch({ id: "customNewsAduoManualSwitch", label: getSwitchModeLabel(false), checked: false });
    modeCol.append(makeLabel("customNewsAduoManualSwitch", "Change mode"), aduoModeSwitch.wrap);

    row.append(quarterCol, modeCol);
    customNewsParams.append(row);

    populateRedesignedDropdown({
      buttonEl: document.getElementById("customNewsAduoQuarterButton"),
      menuEl: document.getElementById("customNewsAduoQuarterMenu"),
      items: CUSTOM_NEWS_ADUO_QUARTERS,
      getValue: item => item.value,
      getLabel: item => item.label,
      placeholderLabel: "Select quarter",
      includeEmpty: false,
      selectedValue: "1",
      bindToggle: true
    });

    if (engines.length) {
      const enginesRow = makeRow();
      const aduoControls = [];

      engines.forEach((engine) => {
        const engineCol = makeCol("quarter");
        engineCol.classList.add("custom-news-aduo-engine-change");
        engineCol.dataset.engineId = String(engine.id);

        const engineCheck = makeCheckbox({ id: `customNewsAduoEnabled${engine.id}`, label: `${engine.name}`, checked: true });
        const deltaInputId = `customNewsAduoDelta${engine.id}`;
        const deltaControl = makeNumberControl({ id: deltaInputId, value: 3, min: -12, max: 12, step: 0.5 });

        engineCol.append(
          engineCheck.wrap,
          makeHint("Rough change (%)"),
          deltaControl.wrap
        );

        enginesRow.append(engineCol);
        aduoControls.push({ control: deltaControl, checkbox: engineCheck.input });
      });

      customNewsParams.append(enginesRow);

      const syncAduoControls = () => {
        const isManual = aduoModeSwitch.input.checked;
        aduoModeSwitch.labelEl.textContent = getSwitchModeLabel(isManual);
        aduoControls.forEach(({ control, checkbox }) => control.setDisabled(!isManual || !checkbox.checked));
      };

      aduoControls.forEach(({ checkbox }) => {
        checkbox.addEventListener("change", syncAduoControls);
      });

      aduoModeSwitch.input.addEventListener("change", syncAduoControls);
      syncAduoControls();
    }
    return;
  }

  if (type === "custom_new") {
    const row = makeRow();

    const galleryCol = makeCol("full");
    galleryCol.append(makeLabel("customNewsImageGrid", "Picture"));

    const imageValue = document.createElement("input");
    imageValue.type = "hidden";
    imageValue.id = "customNewsImageValue";
    galleryCol.append(imageValue);

    const imageGrid = createEl("div", "custom-news-image-grid");
    imageGrid.id = "customNewsImageGrid";

    CUSTOM_NEWS_IMAGE_FILES.forEach(file => {
      const imageCard = document.createElement("button");
      imageCard.type = "button";
      imageCard.className = "custom-news-image-card";
      imageCard.dataset.value = file;

      const thumbnail = document.createElement("img");
      thumbnail.src = getCustomNewsImageSrc(file);
      thumbnail.alt = file;
      thumbnail.loading = "lazy";

      imageCard.append(thumbnail);
      imageCard.addEventListener("click", () => {
        imageValue.value = file;
        updateCustomNewsImagePreview();
      });

      imageGrid.appendChild(imageCard);
    });

    galleryCol.append(imageGrid);

    const promptCol = makeCol("full");
    const infoCol = makeCol("full");
    promptCol.append(
      makeLabel("customNewsPrompt", "Article prompt"),
      makeTextarea({ id: "customNewsPrompt", placeholder: "Describe the story you want the AI to write. The article will still be grounded in the save context and current standings." })
    );

    row.append(galleryCol, promptCol, infoCol);
    customNewsParams.append(row);
    updateCustomNewsImagePreview();
    return;
  }

  const noParams = createEl("div", "custom-news-info");
  noParams.textContent = "No extra parameters for this type.";
  customNewsParams.append(noParams);
}

async function openCustomNewsModal() {
  if (!customNewsModalEl || !customNewsTypeButton || !customNewsTypeMenu || !customNewsCreateBtn) return;
  if (!customNewsModal) customNewsModal = new bootstrap.Modal(customNewsModalEl);

  setCustomNewsError(null);

  const options = await loadCustomNewsOptions();
  if (!options) {
    setCustomNewsError("Failed to load custom news options.");
    return;
  }

  const defaultType = CUSTOM_NEWS_TYPE_DEFS[0]?.value || "";
  populateCustomNewsTypeDropdown({
    buttonEl: customNewsTypeButton,
    menuEl: customNewsTypeMenu,
    items: CUSTOM_NEWS_TYPE_DEFS,
    selectedValue: defaultType,
    onSelect: (value) => {
      setCustomNewsError(null);
      renderCustomNewsParams(String(value), options);
      refreshCustomNewsTitleTemplates();
    }
  });

  const defaultDate = options.currentDay ? excelToDate(options.currentDay) : new Date();
  if (customNewsDateInput) customNewsDateInput.value = toIsoDate(defaultDate);
  if (customNewsTitleInput) customNewsTitleInput.value = "";
  if (customNewsTemplateButton) {
    customNewsTemplateButton.disabled = false;
    customNewsTemplateMenu?.replaceChildren();
    setRedesignedDropdownSelection(customNewsTemplateButton, customNewsTemplateMenu, "", getCustomNewsTitlePlaceholder());
    setRedesignedDropdownOpen(customNewsTemplateButton, false);
  }
  customNewsTemplateWrap?.classList.remove("custom-news-hidden");
  customNewsTitleInput?.classList.add("custom-news-hidden");

  renderCustomNewsParams(getRedesignedDropdownValue(customNewsTypeButton), options);
  refreshCustomNewsTitleTemplates();
  bindCustomNewsLiveRefresh();

  customNewsModal.show();
}

async function submitCustomNews() {
  if (!customNewsTypeButton) return;
  setCustomNewsError(null);

  const type = getCustomNewsSelectedType();
  if (!type) {
    setCustomNewsError("Select a type first.");
    return;
  }
  const dateIso = customNewsDateInput?.value || null;
  const title = customNewsTitleInput?.value || "";
  const titleTemplateRaw = getRedesignedDropdownValue(customNewsTemplateButton);
  const titleTemplateValue = titleTemplateRaw !== "__custom__" ? Number(titleTemplateRaw) : null;
  const titleTemplateIndex = Number.isInteger(titleTemplateValue) ? titleTemplateValue : null;

  const params = {};

  const numFromButtonId = (id) => {
    const btn = document.getElementById(id);
    const raw = getRedesignedDropdownValue(btn);
    if (raw === "" || raw == null) return null;
    return Number(raw);
  };
  const strFromButtonId = (id) => {
    const btn = document.getElementById(id);
    const raw = getRedesignedDropdownValue(btn);
    return raw || null;
  };
  const strFromInputId = (id) => {
    const el = document.getElementById(id);
    return el?.value?.trim?.() || null;
  };
  const numFromInputId = (id) => {
    const el = document.getElementById(id);
    if (!el || el.value === "") return null;
    return Number(el.value);
  };

  const raceId = numFromButtonId("customNewsRaceButton");
  if (raceId != null && raceId > 0) params.raceId = raceId;

  const driverId = numFromButtonId("customNewsDriverButton");
  if (driverId != null && driverId > 0) params.driverId = driverId;

  const fromTeamId = numFromButtonId("customNewsFromTeamButton");
  if (fromTeamId != null && fromTeamId > 0) params.fromTeamId = fromTeamId;

  const toTeamId = numFromButtonId("customNewsToTeamButton");
  if (toTeamId != null && toTeamId > 0) params.toTeamId = toTeamId;

  const renewalTeamId = numFromButtonId("customNewsRenewalTeamButton");
  if (renewalTeamId != null && renewalTeamId > 0) params.renewalTeamId = renewalTeamId;

  const currentTeamId = numFromButtonId("customNewsCurrentTeamButton");
  if (currentTeamId != null && currentTeamId > 0) params.currentTeamId = currentTeamId;

  const teamId = numFromButtonId("customNewsTeamButton");
  if (teamId != null && teamId > 0) params.teamId = teamId;

  const compType = strFromButtonId("customNewsCompTypeButton");
  if (compType) params.compType = compType;

  const drop = numFromInputId('customNewsDrop');
  if (drop != null) params.drop = drop;

  const driver1Id = numFromButtonId("customNewsDriver1Button");
  if (driver1Id != null && driver1Id > 0) params.driver1Id = driver1Id;

  const driver2Id = numFromButtonId("customNewsDriver2Button");
  if (driver2Id != null && driver2Id > 0) params.driver2Id = driver2Id;

  const part = numFromButtonId("customNewsPartButton");
  if (part != null && part > 0) params.part = part;

  const salary = numFromInputId('customNewsSalary');
  if (salary != null) params.salary = salary;

  const endSeason = numFromInputId('customNewsEndSeason');
  if (endSeason != null) params.endSeason = endSeason;

  const happyDriverId = numFromButtonId("customNewsHappyDriverButton");
  if (happyDriverId != null && happyDriverId > 0) params.happyDriverId = happyDriverId;

  const unhappyDriverId = numFromButtonId("customNewsUnhappyDriverButton");
  if (unhappyDriverId != null && unhappyDriverId > 0) params.unhappyDriverId = unhappyDriverId;

  if (type === "silly_season_rumors") {
    const list = [1, 2, 3].map(i => {
      const dBtn = document.getElementById(`customNewsSillyDriver${i}Button`);
      const tBtn = document.getElementById(`customNewsSillyTeam${i}Button`);
      const sEl = document.getElementById(`customNewsSillySalary${i}`);
      const eEl = document.getElementById(`customNewsSillyEndSeason${i}`);
      return {
        driverId: (() => {
          const v = getRedesignedDropdownValue(dBtn);
          const n = Number(v);
          return n > 0 ? n : null;
        })(),
        potentialTeam: (() => {
          const v = getRedesignedDropdownValue(tBtn);
          const n = Number(v);
          return n > 0 ? n : null;
        })(),
        salary: sEl && sEl.value !== "" ? Number(sEl.value) : null,
        endSeason: eEl && eEl.value !== "" ? Number(eEl.value) : null
      };
    });
    params.drivers = list;
  }

  if (type === "turning_point_technical_directive") {
    params.componentId = numFromButtonId("customNewsComponentButton");
    params.reason = strFromInputId("customNewsReason");
    params.effectMode = strFromButtonId("customNewsEffectModeButton");
    params.effectAmount = numFromInputId("customNewsEffectAmount");
  }

  if (type === "turning_point_transfer") {
    params.driverOutId = numFromButtonId("customNewsDriverOutButton");
    params.driverInId = numFromButtonId("customNewsDriverInButton");
    params.reserveDriverId = numFromButtonId("customNewsReserveDriverButton");
  }

  if (type === "turning_point_investment") {
    params.country = strFromButtonId("customNewsCountryButton");
    params.investmentAmount = numFromInputId("customNewsInvestmentAmount");
    params.investmentShare = numFromInputId("customNewsInvestmentShare");
  }

  if (type === "turning_point_dsq") {
    params.component = strFromButtonId("customNewsDsqComponentButton");
  }

  if (type === "turning_point_race_substitution") {
    params.newRaceTrackId = numFromButtonId("customNewsReplacementTrackButton");
    params.reason = strFromInputId("customNewsReason");
  }

  if (type === "turning_point_injury") {
    params.reserveDriverId = numFromButtonId("customNewsReserveDriverButton");
    params.condition = strFromInputId("customNewsInjuryCondition");
    params.reason = strFromInputId("customNewsReason");
    params.racesAffected = numFromInputId("customNewsRacesAffected");
  }

  if (type === "turning_point_engine_regulation") {
    params.changeType = strFromButtonId("customNewsChangeTypeButton");
    params.changeArea = strFromButtonId("customNewsChangeAreaButton");
    params.manualMode = !!document.getElementById("customNewsEngineRegulationManualSwitch")?.checked;
    params.engineChanges = Array.from(document.querySelectorAll(".custom-news-engine-change")).map((engineEl) => {
      const engineId = Number(engineEl.dataset.engineId);
      return {
        engineId,
        value: numFromInputId(`customNewsEngineDelta${engineId}`)
      };
    });
  }

  if (type === "turning_point_young_drivers") {
    params.prospectDriverIds = [1, 2, 3]
      .map(i => numFromButtonId(`customNewsProspect${i}Button`))
      .filter(id => id > 0);
  }

  if (type === "turning_point_aduo") {
    params.quarter = numFromButtonId("customNewsAduoQuarterButton");
    params.manualMode = !!document.getElementById("customNewsAduoManualSwitch")?.checked;
    params.engineChanges = Array.from(document.querySelectorAll(".custom-news-aduo-engine-change")).map((engineEl) => {
      const engineId = Number(engineEl.dataset.engineId);
      return {
        engineId,
        enabled: !!document.getElementById(`customNewsAduoEnabled${engineId}`)?.checked,
        value: numFromInputId(`customNewsAduoDelta${engineId}`)
      };
    });
  }

  if (type === "custom_new") {
    params.image = document.getElementById("customNewsImageValue")?.value || null;
    params.prompt = strFromInputId("customNewsPrompt");

    if (!title.trim()) {
      setCustomNewsError("Custom articles need a title.");
      return;
    }
    if (!params.image) {
      setCustomNewsError("Select an image for the custom article.");
      return;
    }
    if (!params.prompt) {
      setCustomNewsError("Write the prompt for the custom article.");
      return;
    }
  }

  try {
    await new Command("createCustomNews", { type, title, titleTemplateIndex, dateIso, params }).promiseExecute();
    customNewsModal?.hide();
    customNewsOptionsCache = null;

    const newsGrid = document.querySelector(".news-grid");
    newsGrid.innerHTML = '';

    generateNews();
  } catch (e) {
    console.error(e);
    setCustomNewsError(e?.message || "Failed to create custom news.");
  }
}

createCustomNewsBtn?.addEventListener("click", async () => {
  try {
    await openCustomNewsModal();
  } catch (e) {
    console.error(e);
  }
});

customNewsCreateBtn?.addEventListener("click", async () => {
  await submitCustomNews();
});

export function updateNewsYearsButton(message) {
  let years = message.yearsAvailable;
  const newsYearsMenu = document.getElementById("newsSeasonMenu");
  const newsYearsButton = document.getElementById("newsSeasonButton");
  newsYearsMenu.innerHTML = '';

  if (!Array.isArray(years) || years.length === 0) {
    newsYearsButton.querySelector("span").innerText = "Season";
    return;
  }

  years.forEach((year) => {
    const item = document.createElement("a");
    item.classList.add("redesigned-dropdown-item");
    item.href = "#";
    item.dataset.value = year;
    item.innerText = year;
    item.addEventListener("click", function (e) {
      newsYearsButton.querySelector("span").innerText = year;
      const command = new Command("getNewsFromSeason", { season: year });
      command.execute();
    });
    newsYearsMenu.appendChild(item);
  });
  //set the text in the button to the current year
  const lastYear = Math.max(...years);
  newsYearsButton.querySelector("span").innerText = lastYear;

}

async function addTurningPointContexts(prompt, date) {
  const command = new Command("getNews", {});
  let resp = await command.promiseExecute();
  let news = resp.content;

  const newsWithId = Object.entries(news).map(([id, n]) => ({ id, ...n }));
  const turningPointsOutcomes = newsWithId.filter(n => n.id.startsWith('turning_point_outcome_') || n.id.includes('_world_champion'));
  const aduoTurningPoints = newsWithId.filter(n => n.type === "turning_point_aduo");

  if (turningPointsOutcomes.length > 0 || aduoTurningPoints.length > 0) {
    let number = 1;
    const lines = [];

    const addLine = (text) => {
      if (!text) return;
      lines.push(`${number++}. ${text}`);
    };

    const formatList = (list) => {
      if (!list.length) return "";
      if (list.length === 1) return list[0];
      if (list.length === 2) return `${list[0]} and ${list[1]}`;
      return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
    };

    const getAduoEnginesSummary = (engineImprovements) => {
      if (!Array.isArray(engineImprovements) || !engineImprovements.length) return null;

      const getAvgChange = (improvements) => {
        if (!improvements) return 0;
        let sum = 0;
        let count = 0;
        for (const statId of Object.keys(improvements)) {
          sum += Number(improvements[statId]) || 0;
          count += 1;
        }
        return count ? (sum / count) : 0;
      };

      const getPowerChange = (improvements) => {
        if (!improvements) return null;
        if (improvements[10] !== undefined) return Number(improvements[10]) || 0;
        if (improvements["10"] !== undefined) return Number(improvements["10"]) || 0;
        return null;
      };

      const ranked = engineImprovements.map((e) => {
        const improvements = e?.improvements || {};
        const power = getPowerChange(improvements);
        const score = power === null ? getAvgChange(improvements) : power;
        return { name: e?.name || "Unknown manufacturer", score };
      })
        .sort((a, b) => b.score - a.score);

      if (!ranked.length) return null;

      const top = ranked.slice(0, 3);
      const best = Number(top[0].score) || 0;

      const labelFor = (score) => {
        if (best <= 0) return "changed";
        const ratio = score / best;
        if (ratio >= 0.8) return "improved a lot";
        if (ratio >= 0.4) return "improved a bit";
        return "improved slightly";
      };

      const phrases = top.map((e, idx) => {
        const label = labelFor(e.score);
        if (idx === 0) return `${e.name} ${label}`;
        return `${e.name} ${label.replace("improved ", "")}`;
      });

      return formatList(phrases);
    };

    for (const tp of turningPointsOutcomes) {
      const turningDate = tp.date;
      if ((tp.turning_point_type === "positive" || tp.id.includes('_world_champion')) && Number(turningDate) <= Number(date)) {
        if (tp.id.includes("investment")) {
          addLine(`${tp.data.country} made an investment of ${tp.data.investmentAmount} million dollars into ${tp.data.teamName}, buying a ${tp.data.investmentShare}% of their racing division.`);
        }
        else if (tp.id.includes("technical_directive")) {
          addLine(`The FIA introduced a technical directive in relation to the ${tp.data.component} because of ${tp.data.reason}.`);
        }
        else if (tp.id.includes("dsq")) {
          addLine(`After the post-race technical inspection of the ${tp.data.country} GP, both cars from ${tp.data.team} were disqualified due to an ilegality with their ${tp.data.component}.`);
        }
        else if (tp.id.includes("substitution")) {
          addLine(`The race that was going to be held in ${tp.data.originalCountry} was cancelled due to ${tp.data.reason} and was substituted by a race in ${tp.data.substituteCountry}.`);
        }
        else if (tp.id.includes("transfer")) {
          addLine(`${tp.data.driver_out?.name} lost his seat at ${tp.data.team} and ${tp.data.driver_in?.name} has been signed to replace him.`);
        }
        else if (tp.id.includes("injury")) {
          addLine(`${tp.data.driver_affected?.name} suffered ${tp.data.condition?.condition} due to "${tp.data.condition?.reason}", causing him to miss ${tp.data.condition?.races_affected?.length || 1} race(s). ${tp.data.reserve_driver ? `He was replaced by ${tp.data.reserve_driver?.name}.` : ''}`);
        }
        else if (tp.id.includes("_world_champion")) {
          addLine(`${tp.data.driver_name} (${combined_dict[tp.data.driver_team_id]}) won the ${tp.data.season_year} world championship at the ${tp.data.adjective} GP`);
        }
      }
    }

    for (const tp of aduoTurningPoints) {
      if (Number(tp.date) > Number(date)) continue;
      const summary = getAduoEnginesSummary(tp?.data?.engineImprovements);
      if (!summary) continue;
      const quarterString = tp?.data?.quarterString ? `${tp.data.quarterString} quarter` : "this period";
      addLine(`ADUO engine upgrades (${quarterString}): ${summary}.`);
    }

    if (lines.length) {
      prompt += `\n\nHere are some other events that happened through the season. Talk about them if relevant to the article:\n${lines.join("\n")}`;
    }
  }
  return prompt;
}
