/* ==========================================================
   JBALB Sibu Work Portal
   Version : 1.1.0
========================================================== */

const fileIcons = {
    audio: "fa-file-audio",
    csv: "fa-file-csv",
    doc: "fa-file-word",
    docs: "fa-file-word",
    docx: "fa-file-word",
    document: "fa-file-word",
    drawing: "fa-shapes",
    drive: "fa-google-drive",
    excel: "fa-file-excel",
    file: "fa-file",
    folder: "fa-folder",
    form: "fa-clipboard-list",
    image: "fa-file-image",
    jpeg: "fa-file-image",
    jpg: "fa-file-image",
    pdf: "fa-file-pdf",
    photo: "fa-file-image",
    png: "fa-file-image",
    powerpoint: "fa-file-powerpoint",
    ppt: "fa-file-powerpoint",
    pptx: "fa-file-powerpoint",
    script: "fa-code",
    sheet: "fa-file-excel",
    sheets: "fa-file-excel",
    site: "fa-globe",
    slide: "fa-file-powerpoint",
    slides: "fa-file-powerpoint",
    text: "fa-file-lines",
    video: "fa-file-video",
    word: "fa-file-word",
    xls: "fa-file-excel",
    xlsx: "fa-file-excel",
    zip: "fa-file-zipper"
};

const googleMimeTypes = {
    "application/vnd.google-apps.document": {
        icon: "fa-file-word",
        label: "Open Google Doc"
    },
    "application/vnd.google-apps.drawing": {
        icon: "fa-shapes",
        label: "Open Google Drawing"
    },
    "application/vnd.google-apps.file": {
        icon: "fa-file",
        label: "Open File"
    },
    "application/vnd.google-apps.folder": {
        icon: "fa-folder",
        label: "Open Folder"
    },
    "application/vnd.google-apps.form": {
        icon: "fa-clipboard-list",
        label: "Open Google Form"
    },
    "application/vnd.google-apps.jam": {
        icon: "fa-chalkboard",
        label: "Open Google Jamboard"
    },
    "application/vnd.google-apps.map": {
        icon: "fa-map",
        label: "Open Google My Maps"
    },
    "application/vnd.google-apps.presentation": {
        icon: "fa-file-powerpoint",
        label: "Open Google Slide"
    },
    "application/vnd.google-apps.script": {
        icon: "fa-code",
        label: "Open Apps Script"
    },
    "application/vnd.google-apps.site": {
        icon: "fa-globe",
        label: "Open Google Site"
    },
    "application/vnd.google-apps.spreadsheet": {
        icon: "fa-file-excel",
        label: "Open Google Sheet"
    }
};

const folderKeys = ["folders", "subfolders", "children", "items"];
// Keep recently visited folders available across browser sessions. This avoids
// waiting for Apps Script and Google Drive again on repeat visits.
const PORTAL_CACHE_TTL_MS = 15 * 60 * 1000;
const PORTAL_CACHE_PREFIX = "jbalb-portal:v3:";
const VISITOR_ID_STORAGE_KEY = "jbalb-portal:visitor-id";
const RECENT_FILES_ROTATION_MS = 5000;
let recentFilesRotationTimer = null;

document.addEventListener("DOMContentLoaded", initialisePortal);

async function initialisePortal() {

    try {

        showLoading();

        bindLoadingLinks();

        const params = new URLSearchParams(window.location.search);
        const isFolderPage = Boolean(document.getElementById("sheetContainer"));
        const data = await fetchPortalData({
            workspaceId: isFolderPage ? params.get("id") : "",
            folderId: isFolderPage ? params.get("folder") : ""
        });

        updatePortalDetails(data.portal);

        if (document.getElementById("folderContainer")) {

            renderHomePage(data.workspaces);
            renderRecentlyAdded(data.recentFiles);
            void loadPortalCounters();

        }

        if (document.getElementById("sheetContainer")) {

            renderFolderPage(data);

        }

    } catch (error) {

        showError(error.message || "Unable to load portal data. Please check the API configuration.");

    }

}

async function loadPortalCounters() {

    const recentFilesCount = document.getElementById("recentFilesCount");
    const visitorsTodayCount = document.getElementById("visitorsTodayCount");
    const visitorUpdatedAt = document.getElementById("visitorUpdatedAt");

    if (!recentFilesCount || !visitorsTodayCount || !visitorUpdatedAt) {

        return;

    }

    try {

        const config = window.PORTAL_CONFIG || {};
        const endpoint = new URL(config.API_URL);

        endpoint.searchParams.set("action", "counters");
        endpoint.searchParams.set("visitor", getVisitorId());

        const response = await fetch(endpoint.href);

        if (!response.ok) {

            throw new Error("Counter request failed");

        }

        const data = await response.json();
        const counters = data && data.counters;

        if (!counters) {

            throw new Error("Counter data is unavailable");

        }

        recentFilesCount.textContent = Number(counters.recentFiles || 0).toLocaleString();
        visitorsTodayCount.textContent = Number(counters.visitorsToday || 0).toLocaleString();
        visitorUpdatedAt.textContent = formatVisitorTimestamp(counters.visitorUpdatedAt);

    } catch (error) {

        recentFilesCount.textContent = "—";
        visitorsTodayCount.textContent = "—";
        visitorUpdatedAt.textContent = "Counters are temporarily unavailable";

    }

}

function getVisitorId() {

    try {

        const existingId = localStorage.getItem(VISITOR_ID_STORAGE_KEY);

        if (existingId) {

            return existingId;

        }

        const visitorId = window.crypto && crypto.randomUUID
            ? crypto.randomUUID()
            : `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;

        localStorage.setItem(VISITOR_ID_STORAGE_KEY, visitorId);

        return visitorId;

    } catch (error) {

        return `visitor-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    }

}

function formatVisitorTimestamp(timestamp) {

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {

        return "Updated today";

    }

    return `Updated ${new Intl.DateTimeFormat("en-MY", {
        dateStyle: "medium",
        timeStyle: "short"
    }).format(date)}`;

}

function bindLoadingLinks() {

    document.addEventListener("click", event => {

        const link = event.target.closest("a");

        if (!link || link.target === "_blank" || link.href.startsWith("javascript:")) {

            return;

        }

        const currentUrl = new URL(window.location.href);
        const nextUrl = new URL(link.href, window.location.href);

        currentUrl.hash = "";
        nextUrl.hash = "";

        if (currentUrl.href !== nextUrl.href) {

            showLoading();

        }

    });

}

function showLoading() {

    const container = document.getElementById("folderContainer") || document.getElementById("sheetContainer");

    if (container) {

        container.innerHTML = '<div class="loading-message">Loading....</div>';

    }

}

async function fetchPortalData({ workspaceId = "", folderId = "", fileOffset = 0 } = {}) {

    const config = window.PORTAL_CONFIG || {};

    if (!config.API_URL || config.API_URL.includes("PASTE_GOOGLE_APPS_SCRIPT")) {

        throw new Error("Missing Google Apps Script API URL in config.js");

    }

    const endpoint = new URL(config.API_URL);

    if (workspaceId) {

        endpoint.searchParams.set("workspace", workspaceId);

    }

    if (folderId) {

        endpoint.searchParams.set("folder", folderId);

    }

    if (fileOffset > 0) {

        endpoint.searchParams.set("fileOffset", fileOffset);

    }

    const cacheKey = `${PORTAL_CACHE_PREFIX}${endpoint.href}`;
    const cachedData = getCachedPortalData(cacheKey);

    // The home page needs the recentFiles field added by the current backend.
    // Do not keep displaying an older cached home response after that backend
    // has been deployed; a fresh request will obtain the new data immediately.
    if (cachedData && (workspaceId || Array.isArray(cachedData.recentFiles))) return cachedData;

    const response = await fetchPortalResponse(endpoint.href);

    if (!response.ok) {

        throw new Error(`API request failed with status ${response.status}`);

    }

    const text = await response.text();

    let data;

    try {

        data = JSON.parse(text);

    } catch (error) {

        if (text.toLowerCase().includes("<!doctype html") || text.toLowerCase().includes("<html")) {

            throw new Error("The Apps Script API returned an error page instead of portal data. Open the Web App URL directly to view the Apps Script error.");

        }

        throw new Error("The API responded, but it did not return valid JSON. Check the Apps Script doGet() output.");

    }

    if (!data || typeof data !== "object") {

        throw new Error("The API JSON does not include portal data.");

    }

    // The deployed API returns a targeted workspace and folder when query
    // parameters are supplied. Older deployments return the complete tree;
    // support both formats so the portal remains backward compatible.
    if (workspaceId && (!data.workspace || !data.folder) && !Array.isArray(data.workspaces)) {

        throw new Error("The API JSON does not include the requested folder data.");

    }

    if (!workspaceId && !Array.isArray(data.workspaces)) {

        throw new Error("The API JSON does not include the expected workspaces array.");

    }

    // Older Apps Script deployments do not return recentFiles. Leaving those
    // responses uncached means the panel starts working as soon as the updated
    // deployment is published, without a browser-cache wait.
    if (workspaceId || Array.isArray(data.recentFiles)) {

        setCachedPortalData(cacheKey, data);

    }

    return data;

}

async function fetchPortalResponse(url) {

    const attempts = 3;
    let lastError;

    for (let attempt = 0; attempt < attempts; attempt += 1) {

        try {

            const response = await fetch(url);

            if (response.ok) {

                return response;

            }

            lastError = new Error(`API request failed with status ${response.status}`);

            // Apps Script occasionally returns a temporary 404 while a web-app
            // request is waking up. Retry it before showing an error.
            if (response.status !== 404 && response.status < 500) {

                throw lastError;

            }

        } catch (error) {

            lastError = error;

        }

        if (attempt < attempts - 1) {

            await new Promise(resolve => window.setTimeout(resolve, 400 * (attempt + 1)));

        }

    }

    if (lastError && /^API request failed/.test(lastError.message)) {

        throw lastError;

    }

    throw new Error("Unable to reach the Google Apps Script API. Check that the deployment is public and allows access from this page.");

}

function getCachedPortalData(key) {

    try {

        const cached = JSON.parse(localStorage.getItem(key));

        return cached && Date.now() - cached.savedAt < PORTAL_CACHE_TTL_MS ? cached.data : null;

    } catch (error) {

        return null;

    }

}

function setCachedPortalData(key, data) {

    try {

        localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), data }));

    } catch (error) {

        // The portal remains usable when storage is unavailable or full.
    }

}

function updatePortalDetails(portal) {

    if (!portal) {

        return;

    }

    if (portal.title) {

        document.title = portal.title;

        const heading = document.querySelector(".header h1");

        if (heading && !document.getElementById("sheetContainer")) {

            heading.textContent = portal.title;

        }

    }

    const configuredVersion = window.CONFIG && window.CONFIG.VERSION;

    if (configuredVersion || portal.version) {

        const footerVersion = document.querySelector(".footer p:first-child");

        if (footerVersion) {

            footerVersion.textContent = `Version ${configuredVersion || portal.version}`;

        }

    }

}

/* ===========================
   HOME PAGE
=========================== */

function renderHomePage(workspaces) {

    const folderContainer = document.getElementById("folderContainer");

    folderContainer.innerHTML = "";

    if (!workspaces.length) {

        folderContainer.innerHTML = "<p>No workspaces found.</p>";

        return;

    }

    workspaces.forEach(workspace => {

        const card = document.createElement("a");

        card.href = `folder.html?id=${encodeURIComponent(workspace.id)}`;

        card.className = "card";

        card.innerHTML = `

            <div class="card-left">

                <i class="fa-solid ${workspace.icon || "fa-folder"} resource-icon folder-icon"></i>

                <div>

                    <div class="card-title">
                        ${escapeHtml(workspace.title)}
                    </div>

                    <div class="card-subtitle">
                        ${escapeHtml(workspace.description)}
                    </div>

                </div>

            </div>

            <div class="card-right">

                <i class="fa-solid fa-chevron-right"></i>

            </div>

        `;

        folderContainer.appendChild(card);

    });

}

function renderRecentlyAdded(files) {

    const rotator = document.getElementById("recentFilesRotator");
    const dots = document.getElementById("recentFilesDots");
    const position = document.getElementById("recentFilesPosition");

    if (!rotator || !dots || !position) {

        return;

    }

    if (recentFilesRotationTimer) {

        window.clearInterval(recentFilesRotationTimer);
        recentFilesRotationTimer = null;

    }

    rotator.innerHTML = "";
    dots.innerHTML = "";
    position.textContent = "";

    if (!Array.isArray(files)) {

        rotator.innerHTML = '<p class="recent-files-empty">Recently added files are unavailable. Please update the portal service.</p>';
        return;

    }

    const recentFiles = files
        .filter(file => file && file.url)
        .sort((first, second) => new Date(second.createdAt || 0) - new Date(first.createdAt || 0))
        .slice(0, 5);

    if (!recentFiles.length) {

        rotator.innerHTML = '<p class="recent-files-empty">No files have been added yet.</p>';
        return;

    }

    let activeIndex = 0;
    let rotationPaused = false;
    const dotButtons = recentFiles.map((file, index) => {

        const button = document.createElement("button");

        button.type = "button";
        button.className = "recent-files-dot";
        button.setAttribute("aria-label", `Show recent file ${index + 1}: ${getItemTitle(file)}`);
        button.addEventListener("click", () => showItem(index));
        dots.appendChild(button);

        return button;

    });

    function showItem(index) {

        activeIndex = index;
        const file = recentFiles[activeIndex];
        const link = document.createElement("a");
        const icon = document.createElement("i");
        const details = document.createElement("span");
        const title = document.createElement("span");
        const date = document.createElement("span");
        const externalIcon = document.createElement("i");

        link.className = "recent-file-link";
        link.href = file.url;
        link.target = "_blank";
        link.rel = "noopener";
        link.title = `Open ${getItemTitle(file)}`;

        icon.className = `fa-solid ${getFileIcon(file)} resource-icon ${getFileIconClass(file)}`;
        icon.setAttribute("aria-hidden", "true");

        details.className = "recent-file-details";
        title.className = "recent-file-title";
        title.textContent = getItemTitle(file);
        date.className = "recent-file-date";
        date.textContent = formatRecentFileDate(file.createdAt);

        externalIcon.className = "fa-solid fa-arrow-up-right-from-square recent-file-external";
        externalIcon.setAttribute("aria-hidden", "true");

        details.append(title, date);
        link.append(icon, details, externalIcon);
        rotator.replaceChildren(link);

        position.textContent = `${activeIndex + 1} / ${recentFiles.length}`;
        dotButtons.forEach((button, buttonIndex) => {

            const isCurrent = buttonIndex === activeIndex;

            button.classList.toggle("is-active", isCurrent);
            button.setAttribute("aria-current", String(isCurrent));

        });

    }

    function pauseRotation() {

        rotationPaused = true;

    }

    function resumeRotation() {

        rotationPaused = false;

    }

    rotator.addEventListener("mouseenter", pauseRotation);
    rotator.addEventListener("mouseleave", resumeRotation);
    rotator.addEventListener("focusin", pauseRotation);
    rotator.addEventListener("focusout", resumeRotation);

    showItem(activeIndex);

    if (recentFiles.length > 1 && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {

        recentFilesRotationTimer = window.setInterval(() => {

            if (!rotationPaused) {

                showItem((activeIndex + 1) % recentFiles.length);

            }

        }, RECENT_FILES_ROTATION_MS);

    }

}

function formatRecentFileDate(timestamp) {

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) {

        return "Recently added";

    }

    return `Added ${new Intl.DateTimeFormat("en-MY", {
        dateStyle: "medium"
    }).format(date)}`;

}

/* ===========================
   FOLDER PAGE
=========================== */

function renderFolderPage(data) {

    const sheetContainer = document.getElementById("sheetContainer");

    const params = new URLSearchParams(window.location.search);

    const workspaceId = params.get("id");

    const folderId = params.get("folder");
    const folderTrail = getFolderTrail(params);

    const isTargetedResponse = Boolean(data.workspace && data.folder);

    const workspace = isTargetedResponse
        ? data.workspace
        : data.workspaces.find(item => item.id === workspaceId);

    const folder = isTargetedResponse
        ? data.folder
        : folderId ? findFolderById(workspace, folderId) : workspace;

    sheetContainer.innerHTML = "";

    if (!workspace || !folder) {

        sheetContainer.innerHTML = "<p>Folder not found.</p>";

        return;

    }

    document.getElementById("folderTitle").textContent = getItemTitle(folder);

    updateFolderBackButton(workspace, workspaceId, folderId, folderTrail);

    const subfolders = getSubfolders(folder);

    const files = getFiles(folder);

    if (!subfolders.length && !files.length) {

        sheetContainer.innerHTML = "<p>No folders or files found.</p>";

        return;

    }

    subfolders.forEach(subfolder => {

        const childTrail = folderId ? [...folderTrail, folder.id] : [];

        sheetContainer.appendChild(createFolderCard(workspace.id, subfolder, childTrail));

    });

    files.forEach(file => {

        sheetContainer.appendChild(createFileCard(file));

    });

    if (folder.hasMoreFiles) {

        sheetContainer.appendChild(createLoadMoreFilesButton(workspace.id, folder.id, files.length));

    }

}

function createLoadMoreFilesButton(workspaceId, folderId, initialOffset) {

    const button = document.createElement("button");

    button.type = "button";
    button.className = "load-more-button";
    button.dataset.offset = String(initialOffset);
    button.innerHTML = '<i class="fa-solid fa-plus"></i> Load more files';

    button.addEventListener("click", async () => {

        const offset = Number(button.dataset.offset || 0);

        button.disabled = true;
        button.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Loading files…';

        try {

            const data = await fetchPortalData({ workspaceId, folderId, fileOffset: offset });
            const files = getFiles(data.folder);

            files.forEach(file => {

                button.before(createFileCard(file));

            });

            const nextOffset = offset + files.length;

            if (data.folder.hasMoreFiles && files.length) {

                button.dataset.offset = String(nextOffset);
                button.disabled = false;
                button.innerHTML = '<i class="fa-solid fa-plus"></i> Load more files';

            } else {

                button.remove();

            }

        } catch (error) {

            button.disabled = false;
            button.innerHTML = '<i class="fa-solid fa-rotate-right"></i> Try loading more files';

        }

    });

    return button;

}


function createFolderCard(workspaceId, folder, folderTrail = []) {

    const card = document.createElement("a");

    // Folder contents are loaded on demand. A newly-created folder normally
    // has no children in the current response yet, so it must still navigate
    // within the portal instead of opening its Google Drive URL.
    const destination = new URL("folder.html", window.location.href);

    destination.searchParams.set("id", workspaceId);
    destination.searchParams.set("folder", folder.id);

    if (folderTrail.length) {

        destination.searchParams.set("trail", folderTrail.join(","));

    }

    card.href = `${destination.pathname}${destination.search}`;

    card.className = "card";

    card.innerHTML = `

            <div class="card-left">

                <i class="fa-solid ${folder.icon || "fa-folder"} resource-icon folder-icon"></i>

                <div>

                    <div class="card-title">
                        ${escapeHtml(getItemTitle(folder))}
                    </div>

                    <div class="card-subtitle">
                        ${escapeHtml(getFolderLabel(folder))}
                    </div>

                </div>

            </div>

            <div class="card-right">

                <i class="fa-solid fa-chevron-right"></i>

            </div>

        `;

    return card;

}

function getFolderTrail(params) {

    const trail = String(params.get("trail") || "")
        .split(",")
        .map(folderId => folderId.trim())
        .filter(Boolean);

    // Supports links created by the previous version while they remain open.
    const legacyParentId = String(params.get("parent") || "").trim();

    if (!trail.length && legacyParentId) {

        trail.push(legacyParentId);

    }

    return trail;
}

function updateFolderBackButton(workspace, workspaceId, folderId, folderTrail) {

    const backButton = document.getElementById("backButton");

    if (!backButton) {

        return;

    }

    const label = backButton.querySelector("span");

    if (!folderId) {

        backButton.href = "index.html";

        if (label) label.textContent = "Back to Home";

        return;

    }

    const destination = new URL("folder.html", window.location.href);

    destination.searchParams.set("id", workspaceId || workspace.id);

    if (folderTrail.length) {

        const parentFolderId = folderTrail[folderTrail.length - 1];
        const parentTrail = folderTrail.slice(0, -1);

        destination.searchParams.set("folder", parentFolderId);

        if (parentTrail.length) {

            destination.searchParams.set("trail", parentTrail.join(","));

        }

        if (label) label.textContent = "Back to Previous Folder";

    } else {

        if (label) label.textContent = `Back to ${getItemTitle(workspace)}`;

    }

    backButton.href = `${destination.pathname}${destination.search}`;
}

function createFileCard(file) {

    const card = document.createElement("a");

    card.href = file.url;

    card.target = "_blank";

    card.rel = "noopener";

    card.className = "card";

    card.innerHTML = `

                <div class="card-left">

                    <i class="fa-solid ${getFileIcon(file)} resource-icon ${getFileIconClass(file)}"></i>

                    <div>

                        <div class="card-title">
                            ${escapeHtml(getItemTitle(file))}
                        </div>

                        <div class="card-subtitle">
                            ${getFileLabel(file)}
                        </div>

                    </div>

                </div>

                <div class="card-right">

                    <i class="fa-solid fa-arrow-up-right-from-square"></i>

                </div>

            `;

    return card;

}

function findFolderById(folder, id) {

    if (!folder) {

        return null;

    }

    if (folder.id === id) {

        return folder;

    }

    for (const subfolder of getSubfolders(folder)) {

        const match = findFolderById(subfolder, id);

        if (match) {

            return match;

        }

    }

    return null;

}

function getSubfolders(folder) {

    if (!folder) {

        return [];

    }

    const nestedFolders = folderKeys
        .flatMap(key => Array.isArray(folder[key]) ? folder[key] : [])
        .filter(isFolderItem);

    const fileFolders = Array.isArray(folder.files) ? folder.files.filter(isFolderItem) : [];

    return getUniqueItems([...nestedFolders, ...fileFolders]);

}

function getFiles(folder) {

    if (!folder) {

        return [];

    }

    const nestedFiles = folderKeys
        .flatMap(key => Array.isArray(folder[key]) ? folder[key] : [])
        .filter(file => !isFolderItem(file));

    const files = Array.isArray(folder.files) ? folder.files.filter(file => !isFolderItem(file)) : [];

    return getUniqueItems([...nestedFiles, ...files]);

}

function getUniqueItems(items) {

    const seen = new Set();

    return items.filter(item => {

        const key = item && (item.id || item.url || item.name || item.title);

        if (!key || seen.has(key)) {

            return false;

        }

        seen.add(key);

        return true;

    });

}

function isFolderItem(item) {

    if (!item) {

        return false;

    }

    const type = String(item.type || "").toLowerCase();

    const mimeType = String(item.mimeType || "").toLowerCase();

    return type === "folder" || mimeType === "application/vnd.google-apps.folder" || hasNestedItems(item);

}

function hasNestedItems(item) {

    if (!item) {

        return false;

    }

    return folderKeys.some(key => Array.isArray(item[key]) && item[key].length) || (Array.isArray(item.files) && item.files.length);

}

function getFolderLabel(folder) {

    return folder.description || "Open folder";

}

function getItemTitle(item) {

    return item.title || item.name || "Untitled";

}

function getFileIcon(file) {

    const mimeType = String(file.mimeType || "").toLowerCase();

    if (googleMimeTypes[mimeType]) {

        return googleMimeTypes[mimeType].icon;

    }

    const inferredType = getInferredFileType(file);

    if (inferredType && fileIcons[inferredType]) {

        return fileIcons[inferredType];

    }

    const type = String(file.type || "").toLowerCase();

    if (fileIcons[type]) {

        return fileIcons[type];

    }

    if (mimeType.startsWith("image/")) {

        return fileIcons.image;

    }

    if (mimeType.startsWith("video/")) {

        return fileIcons.video;

    }

    if (mimeType.startsWith("audio/")) {

        return fileIcons.audio;

    }

    const extension = getFileExtension(file.name);

    return fileIcons[extension] || "fa-file";

}

function getFileIconClass(file) {

    const mimeType = String(file.mimeType || "").toLowerCase();
    const type = String(getInferredFileType(file) || file.type || "").toLowerCase();

    if (mimeType === "application/vnd.google-apps.document" || ["doc", "docs", "docx", "document", "word"].includes(type)) {

        return "file-icon-document";

    }

    if (mimeType === "application/vnd.google-apps.spreadsheet" || ["sheet", "sheets", "csv", "xls", "xlsx", "excel"].includes(type)) {

        return "file-icon-spreadsheet";

    }

    if (mimeType === "application/vnd.google-apps.presentation" || ["slide", "slides", "ppt", "pptx", "powerpoint"].includes(type)) {

        return "file-icon-presentation";

    }

    if (type === "pdf") {

        return "file-icon-pdf";

    }

    if (["image", "photo", "jpg", "jpeg", "png"].includes(type) || mimeType.startsWith("image/")) {

        return "file-icon-image";

    }

    if (type === "video" || mimeType.startsWith("video/")) {

        return "file-icon-video";

    }

    if (type === "audio" || mimeType.startsWith("audio/")) {

        return "file-icon-audio";

    }

    if (type === "zip") {

        return "file-icon-archive";

    }

    return "file-icon-default";

}

function getFileLabel(file) {

    const mimeType = String(file.mimeType || "").toLowerCase();

    if (googleMimeTypes[mimeType]) {

        return googleMimeTypes[mimeType].label;

    }

    const inferredType = getInferredFileType(file);

    if (inferredType) {

        return getFileTypeLabel(inferredType);

    }

    const type = String(file.type || "").toLowerCase();

    if (!type) {

        return "Open File";

    }

    return getFileTypeLabel(type);

}

function getInferredFileType(file) {

    const url = String(file.url || file.link || file.href || "").toLowerCase();

    if (url.includes("docs.google.com/document")) {

        return "doc";

    }

    if (url.includes("docs.google.com/spreadsheets")) {

        return "sheet";

    }

    if (url.includes("docs.google.com/presentation")) {

        return "slide";

    }

    if (url.includes("docs.google.com/forms")) {

        return "form";

    }

    if (url.includes("docs.google.com/drawings")) {

        return "drawing";

    }

    if (url.includes("drive.google.com/drive/folders")) {

        return "folder";

    }

    if (url.includes("script.google.com")) {

        return "script";

    }

    if (url.includes("sites.google.com")) {

        return "site";

    }

    const extension = getFileExtension(file.name || file.title);

    if (extension && fileIcons[extension]) {

        return extension;

    }

    if (url.includes("drive.google.com")) {

        return "drive";

    }

    return "";

}

function getFileTypeLabel(type) {

    if (type === "folder") {

        return "Open Folder";

    }

    if (type === "sheet" || type === "sheets") {

        return "Open Google Sheet";

    }

    if (type === "doc" || type === "docs" || type === "docx" || type === "document") {

        return "Open Google Doc";

    }

    if (type === "slide" || type === "slides") {

        return "Open Google Slide";

    }

    if (type === "form") {

        return "Open Google Form";

    }

    if (type === "drawing") {

        return "Open Google Drawing";

    }

    if (type === "drive") {

        return "Open Google Drive";

    }

    if (type === "script") {

        return "Open Apps Script";

    }

    if (type === "site") {

        return "Open Google Site";

    }

    if (type === "pdf") {

        return "Open PDF";

    }

    if (type === "excel" || type === "csv" || type === "xls" || type === "xlsx") {

        return "Open Spreadsheet";

    }

    if (type === "word") {

        return "Open Word Document";

    }

    if (type === "powerpoint" || type === "ppt" || type === "pptx") {

        return "Open PowerPoint";

    }

    if (type === "image" || type === "photo" || type === "jpg" || type === "jpeg" || type === "png") {

        return "Open Image";

    }

    if (type === "video") {

        return "Open Video";

    }

    if (type === "audio") {

        return "Open Audio";

    }

    if (type === "zip") {

        return "Open Zip File";

    }

    if (!type) {

        return "Open File";

    }

    return `Open ${String(type).charAt(0).toUpperCase()}${String(type).slice(1)}`;

}

function getFileExtension(name) {

    const parts = String(name || "").toLowerCase().split(".");

    return parts.length > 1 ? parts.pop() : "";

}

function showError(message) {

    const container = document.getElementById("folderContainer") || document.getElementById("sheetContainer");

    if (container) {

        container.innerHTML = `<p>${escapeHtml(message)}</p>`;

    }

}

function escapeHtml(value) {

    return String(value || "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#039;");

}
