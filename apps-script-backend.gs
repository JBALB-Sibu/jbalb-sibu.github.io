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
const JBALB_PORTAL_CACHE_SECONDS = 120;
const JBALB_RECENT_FILE_DAYS = 7;
const JBALB_VISITOR_PROPERTY_KEY = "jbalbPortalVisitors";

function doGet(e) {
  const action = e && e.parameter ? e.parameter.action : "";

  if (action === "counters") {
    return getJbalbJsonOutput(JSON.stringify(getJbalbPortalCounters(e.parameter.visitor)));
  }

  const workspaceId = e && e.parameter ? e.parameter.workspace : "";
  const folderId = e && e.parameter ? e.parameter.folder : "";
  const cache = CacheService.getScriptCache();
  const cacheKey = getJbalbPortalCacheKey(workspaceId, folderId);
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
    output.folder = getJbalbFolderData(folder);
  } else {
    output.workspaces = getJbalbWorkspaces();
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

function getJbalbPortalCacheKey(workspaceId, folderId) {
  return `portal:${workspaceId || "home"}:${folderId || "root"}`;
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

function getJbalbFolderData(folder) {
  const files = getJbalbFolderFiles(folder);
  const folders = getJbalbSubfolders(folder);

  return {
    id: folder.getId(),
    name: folder.getName(),
    title: folder.getName(),
    url: folder.getUrl(),
    type: "folder",
    icon: "fa-folder",
    fileCount: files.length,
    folderCount: folders.length,
    folders,
    files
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
    icon: "fa-folder",
    fileCount: countJbalbIterator(folder.getFiles()),
    folderCount: countJbalbIterator(folder.getFolders())
  };
}

function countJbalbIterator(iterator) {
  let count = 0;

  while (iterator.hasNext()) {
    iterator.next();
    count += 1;
  }

  return count;
}

function getJbalbFolderDescription(folder) {
  if (folder.folderCount && folder.fileCount) {
    return `${folder.folderCount} folders, ${folder.fileCount} files`;
  }

  if (folder.folderCount) {
    return `${folder.folderCount} folders`;
  }

  return `${folder.fileCount} files`;
}

function getJbalbFolderFiles(folder) {
  const files = [];
  const iterator = folder.getFiles();

  while (iterator.hasNext()) {
    const file = iterator.next();

    files.push({
      id: file.getId(),
      name: file.getName(),
      url: file.getUrl(),
      mimeType: file.getMimeType(),
      type: getJbalbPortalFileType(file),
      updated: file.getLastUpdated().toISOString()
    });
  }

  files.sort((first, second) => first.name.localeCompare(second.name));

  return files;
}

function getJbalbPortalFileType(file) {
  const mimeType = file.getMimeType();
  const name = file.getName();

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
