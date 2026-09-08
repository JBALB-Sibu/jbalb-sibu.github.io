/* ==========================================================
   JBALB Sibu Work Portal - Google Apps Script Backend

   Paste this into the Apps Script project used by config.js, then
   deploy it as a Web App. It turns every folder inside the main
   portal Drive folder into a workspace automatically.
========================================================== */

const JBALB_PORTAL_DETAILS = {
  title: "JBALB Sibu Work Portal",
  version: "2.6.0"
};

// Optional: paste the parent Drive folder ID here if more than one folder has this name.
const JBALB_PORTAL_PARENT_FOLDER_ID = "";
const JBALB_PORTAL_PARENT_FOLDER_NAME = "JBALB Sibu Workspace Portal";
const JBALB_PORTAL_CACHE_SECONDS = 600;
const JBALB_FILES_PER_PAGE = 50;
const JBALB_RECENT_FILE_DAYS = 7;
const JBALB_RECENT_FILES_LIMIT = 5;
const JBALB_VISITOR_PROPERTY_KEY = "jbalbPortalVisitors";

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : "";

  if (action === "counters") {
    return getJbalbJsonOutput(JSON.stringify(getJbalbPortalCounters(e.parameter.visitor)));
  }

  const workspaceId = e && e.parameter ? e.parameter.workspace : "";
  const folderId = e && e.parameter ? e.parameter.folder : "";
  const fileOffset = getJbalbFileOffset(e && e.parameter ? e.parameter.fileOffset : "");
  const cache = CacheService.getScriptCache();
  const cacheKey = getJbalbPortalCacheKey(workspaceId, folderId, fileOffset);
  const cachedOutput = cache.get(cacheKey);

  if (cachedOutput) {
    return getJbalbJsonOutput(cachedOutput);
  }

  const output = {
    portal: {
      ...JBALB_PORTAL_DETAILS,
      generated: new Date().toISOString()
    }
  };

  if (workspaceId) {
    const workspace = DriveApp.getFolderById(workspaceId);
    const folder = folderId ? DriveApp.getFolderById(folderId) : workspace;

    output.workspace = getJbalbFolderSummary(workspace);
    output.workspace.description = getJbalbFolderDescription(output.workspace);
    output.folder = getJbalbFolderData(folder, fileOffset);
  } else {
    output.workspaces = getJbalbWorkspaces();
    output.recentFiles = getJbalbRecentFiles(JBALB_RECENT_FILES_LIMIT);
  }

  const json = JSON.stringify(output);

  // Cache shared results briefly. This reduces repeated Drive reads when
  // several colleagues open the same workspace at the same time.
  try {
    cache.put(cacheKey, json, JBALB_PORTAL_CACHE_SECONDS);
  } catch (error) {
    // The portal still works if a response exceeds the Apps Script cache limit.
  }

  return getJbalbJsonOutput(json);
}

function getJbalbFileOffset(value) {
  const offset = Number(value);

  return Number.isSafeInteger(offset) && offset > 0 ? offset : 0;
}

function getJbalbPortalCacheKey(workspaceId, folderId, fileOffset) {
  return `portal:${workspaceId || "home"}:${folderId || "root"}:${fileOffset || 0}`;
}

function getJbalbJsonOutput(json) {
  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function getJbalbPortalCounters(visitorId) {
  const visitorStats = recordJbalbVisitor(visitorId);
  const cache = CacheService.getScriptCache();
  const cacheKey = "portal:counters";
  const cachedStats = cache.get(cacheKey);
  let stats;

  if (cachedStats) {
    stats = JSON.parse(cachedStats);
  } else {
    stats = getJbalbRecentFileStats();

    try {
      cache.put(cacheKey, JSON.stringify(stats), JBALB_PORTAL_CACHE_SECONDS);
    } catch (error) {
      // Counters remain available if a cache write fails.
    }
  }

  return {
    counters: {
      recentFiles: stats.recentFiles,
      recentFileDays: JBALB_RECENT_FILE_DAYS,
      visitorsToday: visitorStats.visitorsToday,
      visitorUpdatedAt: visitorStats.updatedAt
    }
  };
}

function getJbalbRecentFileStats() {
  const since = new Date(Date.now() - JBALB_RECENT_FILE_DAYS * 24 * 60 * 60 * 1000);

  return {
    recentFiles: countJbalbRecentFiles(getJbalbPortalParentFolder(), since)
  };
}

function getJbalbRecentFiles(limit) {
  const recentFiles = [];

  collectJbalbRecentFiles(getJbalbPortalParentFolder(), recentFiles, limit);

  return recentFiles;
}

function collectJbalbRecentFiles(folder, recentFiles, limit) {
  const files = folder.getFiles();

  while (files.hasNext()) {
    const file = files.next();
    const name = file.getName();
    const mimeType = file.getMimeType();

    recentFiles.push({
      id: file.getId(),
      name,
      title: name,
      url: file.getUrl(),
      mimeType,
      type: getJbalbPortalFileType(mimeType, name),
      createdAt: file.getDateCreated().toISOString()
    });
  }

  recentFiles.sort((first, second) => new Date(second.createdAt) - new Date(first.createdAt));
  recentFiles.splice(limit);

  const folders = folder.getFolders();

  while (folders.hasNext()) {
    collectJbalbRecentFiles(folders.next(), recentFiles, limit);
  }
}

function countJbalbRecentFiles(folder, since) {
  let count = 0;
  const files = folder.getFiles();

  while (files.hasNext()) {
    const file = files.next();

    if (file.getDateCreated() >= since) {
      count += 1;
    }
  }

  const folders = folder.getFolders();

  while (folders.hasNext()) {
    count += countJbalbRecentFiles(folders.next(), since);
  }

  return count;
}

function recordJbalbVisitor(visitorId) {
  const lock = LockService.getScriptLock();
  const now = new Date();
  const today = Utilities.formatDate(now, Session.getScriptTimeZone(), "yyyy-MM-dd");
  const safeVisitorId = /^[a-zA-Z0-9-]{12,100}$/.test(String(visitorId || ""))
    ? String(visitorId)
    : "";

  lock.waitLock(5000);

  try {
    const properties = PropertiesService.getScriptProperties();
    const savedStats = properties.getProperty(JBALB_VISITOR_PROPERTY_KEY);
    let stats;

    try {
      stats = JSON.parse(savedStats || "{}");
    } catch (error) {
      stats = {};
    }

    if (stats.date !== today || !Array.isArray(stats.visitors)) {
      stats = { date: today, visitors: [] };
    }

    if (safeVisitorId && !stats.visitors.includes(safeVisitorId)) {
      stats.visitors.push(safeVisitorId);
    }

    stats.updatedAt = now.toISOString();
    properties.setProperty(JBALB_VISITOR_PROPERTY_KEY, JSON.stringify(stats));

    return {
      visitorsToday: stats.visitors.length,
      updatedAt: stats.updatedAt
    };
  } finally {
    lock.releaseLock();
  }
}

function getJbalbWorkspaces() {
  const parentFolder = getJbalbPortalParentFolder();

  return getJbalbSubfolders(parentFolder).map(workspace => ({
    ...workspace,
    description: getJbalbFolderDescription(workspace)
  }));
}

function getJbalbPortalParentFolder() {
  if (JBALB_PORTAL_PARENT_FOLDER_ID) {
    return DriveApp.getFolderById(JBALB_PORTAL_PARENT_FOLDER_ID);
  }

  const folders = DriveApp.getFoldersByName(JBALB_PORTAL_PARENT_FOLDER_NAME);

  if (!folders.hasNext()) {
    throw new Error(`Folder not found: ${JBALB_PORTAL_PARENT_FOLDER_NAME}`);
  }

  return folders.next();
}

function getJbalbFolderData(folder, fileOffset) {
  const filePage = getJbalbFolderFiles(folder, fileOffset);
  const folders = getJbalbSubfolders(folder);

  return {
    id: folder.getId(),
    name: folder.getName(),
    title: folder.getName(),
    url: folder.getUrl(),
    type: "folder",
    icon: "fa-folder",
    folders,
    files: filePage.files,
    hasMoreFiles: filePage.hasMoreFiles
  };
}

function getJbalbSubfolders(folder) {
  const folders = [];
  const iterator = folder.getFolders();

  while (iterator.hasNext()) {
    const childFolder = iterator.next();

    folders.push(getJbalbFolderSummary(childFolder));
  }

  folders.sort((first, second) => first.name.localeCompare(second.name));

  return folders;
}

function getJbalbFolderSummary(folder) {
  return {
    id: folder.getId(),
    name: folder.getName(),
    title: folder.getName(),
    url: folder.getUrl(),
    type: "folder",
    icon: "fa-folder"
  };
}

function getJbalbFolderDescription(folder) {
  return "Open workspace";
}

function getJbalbFolderFiles(folder, offset) {
  const files = [];
  const iterator = folder.getFiles();
  let skipped = 0;

  while (iterator.hasNext() && skipped < offset) {
    iterator.next();
    skipped += 1;
  }

  while (iterator.hasNext() && files.length < JBALB_FILES_PER_PAGE) {
    const file = iterator.next();
    const name = file.getName();
    const mimeType = file.getMimeType();

    files.push({
      id: file.getId(),
      name,
      url: file.getUrl(),
      mimeType,
      type: getJbalbPortalFileType(mimeType, name)
    });
  }

  files.sort((first, second) => first.name.localeCompare(second.name));

  return {
    files,
    hasMoreFiles: iterator.hasNext()
  };
}

function getJbalbPortalFileType(mimeType, name) {

  if (mimeType === MimeType.GOOGLE_DOCS) return "doc";
  if (mimeType === MimeType.GOOGLE_FORMS) return "form";
  if (mimeType === MimeType.GOOGLE_SHEETS) return "sheet";
  if (mimeType === MimeType.GOOGLE_SLIDES) return "slide";
  if (mimeType === MimeType.PDF) return "pdf";
  if (mimeType.indexOf("image/") === 0) return "image";
  if (mimeType.indexOf("video/") === 0) return "video";
  if (mimeType.indexOf("audio/") === 0) return "audio";

  const extension = getJbalbFileExtension(name);

  if (extension) return extension;

  return "file";
}

function getJbalbFileExtension(name) {
  const parts = String(name || "").toLowerCase().split(".");

  return parts.length > 1 ? parts.pop() : "";
}
