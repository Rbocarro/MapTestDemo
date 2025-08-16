const OSD_CDN =
  "https://openseadragon.github.io/openseadragon/openseadragon.min.js";
const PAPA_CDN =
  "https://cdnjs.cloudflare.com/ajax/libs/PapaParse/5.3.2/papaparse.min.js";

function loadScript(url) {
  return new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = url;
    s.onload = res;
    s.onerror = rej;
    document.head.appendChild(s);
  });
}

(async function init() {
  await loadScript(OSD_CDN);
  await loadScript(PAPA_CDN);

  const sheetCsvUrl =
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRtLXF6esX1WNexEUBf1rHkLHxdjAu_tABV6SYKNq3HKSuVeA8gTqw3tNQDL4gHKunQOAP-ydYiMhZ1/pub?output=csv";

  const imageUrl =
    "https://tile.loc.gov/image-services/iiif/service:gdc:gdcwdl:wd:l_:00:02:2:wdl_00022:cart325183/full/pct:50/0/default.jpg";

  const viewer = OpenSeadragon({
    id: "openseadragon",
    prefixUrl: "https://openseadragon.github.io/openseadragon/images/",
    showNavigator: false,
    showNavigationControl: false,
    constrainDuringPan: true,
    visibilityRatio: 0.9,
    minZoomLevel: 0.77,
    tileSources: { type: "image", url: imageUrl }
  });

  const markerLayer = document.getElementById("marker-layer");
  const infoPanel = document.getElementById("info-panel");
  const closeBtn = document.getElementById("close-panel");
  const titleEl = document.getElementById("info-title");
  const descEl = document.getElementById("info-desc");
  const wikiLink = document.getElementById("wiki-link");
  const mapIframe = document.getElementById("map-iframe");
  const resourcesList = document.getElementById("resources-list");

  let markers = [];

  // Parse CSV from a URL 
  function loadMarkersFromCSV(url) {
    return new Promise((resolve, reject) => {
      if (!window.Papa) return reject(new Error("PapaParse not loaded"));

      Papa.parse(url, {
        download: true,
        header: true,
        skipEmptyLines: true,
        // normalize headers: trim, lower-case, spaces -> underscore
        transformHeader: (h) =>
          (h || "").toString().trim().toLowerCase().replace(/\s+/g, "_"),
        complete: function (results) {
          if (!results || !results.data) return reject(new Error("No data"));
          try {
            const parsed = results.data
              .map((r) => csvRowToMarker(r))
              .filter(Boolean);
            resolve(parsed);
          } catch (e) {
            reject(e);
          }
        },
        error: function (err) {
          reject(err);
        }
      });
    });
  }

  
function csvRowToMarker(row) {
  if (!row) return null;

  // expected normalized keys: id, x, y, title, description, wikipedia_page, lat, long, resources
  const id =
    (row.id || "").toString().trim() ||
    `m-${Math.random().toString(36).slice(2, 8)}`;

  const x = parseFloat((row.x ?? row.img_x ?? "").toString().trim());
  const y = parseFloat((row.y ?? row.img_y ?? "").toString().trim());
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    // skip rows that don't have valid image coordinates
    console.warn("Skipping CSV row with invalid x/y:", row);
    return null;
  }

  const title = (row.title || row.name || "").toString().trim();
  const desc = (row.description || row.desc || "").toString().trim();
  const imageUrl = (row.image_url || row.image || "").toString().trim(); // New line for image URL

  const lat =
    row.lat !== undefined && row.lat !== "" ? Number(row.lat) : null;
  const lng =
    row.long !== undefined && row.long !== "" ? Number(row.long) : null;

  // resources: split on comma, semicolon or pipe
  const resourcesRaw = (row.resources || row.links || "").toString().trim();
  const resources = resourcesRaw
    ? resourcesRaw
        .split(/[,;]\s*/) // Split on comma or semicolon
        .map(s => s.trim())
        .filter(Boolean)
        .map(item => {
          // Split each item into text and URL
          const parts = item.split(/\|/);
          return {
            text: parts[0]?.trim() || parts[0] || "Link",
            url: parts[1]?.trim() || parts[0] || "#" // Fallback to the whole string if no pipe
          };
        })
    : [];
  
  return { id, x, y, title, desc, imageUrl, lat, lng, resources };
}

  function renderMarkers() {
    markerLayer.innerHTML = "";
    markers.forEach((m) => {
      const el = document.createElement("div");
      el.className = "marker";
      el.dataset.id = m.id;
      el.title = m.title || "";
      el.style.position = "absolute";
      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        showInfoFor(m);
      });
      markerLayer.appendChild(el);
      m.el = el;
    });
    updateMarkers();
  }

  function updateMarkers() {
    const item =
      viewer.world && viewer.world.getItemAt(0)
        ? viewer.world.getItemAt(0)
        : null;
    if (!item) return;
    markers.forEach((m) => {
      if (!m.el) return;
      const imagePoint = new OpenSeadragon.Point(m.x, m.y);
      const vPoint = viewer.viewport.imageToViewportCoordinates(imagePoint);
      const pixel = viewer.viewport.viewportToViewerElementCoordinates(vPoint);
      m.el.style.left = pixel.x + "px";
      m.el.style.top = pixel.y + "px";
    });
  }

// In the showInfoFor function, update to show image:
function showInfoFor(marker) {
  titleEl.textContent = marker.title || "Untitled";
  descEl.textContent = marker.desc || "";
  
  // Handle the image display
  const infoImage = document.getElementById('info-image');
  if (marker.imageUrl) {
    infoImage.src = marker.imageUrl;
    infoImage.alt = marker.title || "";
    infoImage.style.display = 'block';
  } else {
    infoImage.style.display = 'none';
  }
  
  mapIframe.src =
    marker.lat !== null && marker.lng !== null
      ? `https://www.google.com/maps?q=${marker.lat},${marker.lng}&output=embed`
      : "";
  resourcesList.innerHTML = "";
  (marker.resources || []).forEach((resource) => {
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = resource.url;
    a.textContent = resource.text;
    a.target = "_blank"; // Open in new tab
    a.rel = "noopener noreferrer"; // Security best practice
    li.appendChild(a);
    resourcesList.appendChild(li);
  });
  infoPanel.classList.remove("closed");
  infoPanel.classList.add("open");
}

  function closePanel() {
    document.getElementById("info-panel").classList.remove("open");
  }

  closeBtn.addEventListener("click", closePanel);

  viewer.addHandler("canvas-click", function (event) {
    if (event.originalEvent.shiftKey) {
      const webPoint = event.position;
      const imgPt = viewer.viewport.viewerElementToImageCoordinates(webPoint);
      console.log("image coords:", Math.round(imgPt.x), Math.round(imgPt.y));
      return;
    }
    closePanel();
  });

  // Option A: load CSV from remote URL (Google Sheets export)
  viewer.addHandler("open", async () => {
    updateMarkers();
    try {
      const parsedMarkers = await loadMarkersFromCSV(sheetCsvUrl);
      markers = parsedMarkers;
      renderMarkers();
      viewer.addHandler("viewport-change", updateMarkers);
      window.addEventListener("resize", updateMarkers);
      console.log("Loaded markers:", markers.length);
    } catch (err) {
      console.error("Failed to load markers from CSV:", err);
    }
  });
})();
