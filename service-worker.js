// Cache-first app shell so the assessment tool works fully offline in the field.
var CACHE_NAME = "cash-ipc-tool-v10";
var APP_SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./data.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png",
  "./hospital-logo.png",
  "./opd-docs.js",
  "./dashboards.js",
  // Health Literacy tab — the toolkit forms and the toolkit document.
  "./health-literacy.js",
  "./docs/EKGH_Health_Literacy_Assessment_Toolkit.docx",
  // OPD Documents tab — the final OPD appointment-bot documents, kept offline.
  "./n8n/opd-appointment-brief.html",
  "./n8n/README-opd-appointments.md",
  "./n8n/SETUP-CHECKLIST.md",
  "./n8n/appointments-spreadsheet-template.xlsx",
  "./n8n/eka-kotebe-opd-appointments.json",
  "./n8n/appointments-headers.csv",
  "./n8n/clinics-headers.csv",
  "./n8n/clinics-example.csv",
  "./n8n/education-centers-headers.csv",
  "./n8n/education-centers-example.csv",
  "./n8n/appt-outbound-headers.csv",
  "./n8n/appt-responses-headers.csv",
  "./n8n/call-queue-headers.csv",
];

// SheetJS is loaded from a CDN with a plain <script> tag, so its response is
// opaque and the runtime handler below never caches it (response.ok is false).
// Pre-cache it explicitly on install, or the .xlsx exports break in the field.
var VENDOR = ["https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js"];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      return cache.addAll(APP_SHELL).then(function () {
        // Best effort, and cache.add() rejects opaque responses — fetch/put instead.
        return Promise.all(VENDOR.map(function (url) {
          return fetch(url, { mode: "no-cors", cache: "reload" })
            .then(function (res) { return cache.put(url, res); })
            .catch(function () {});
        }));
      });
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k !== CACHE_NAME; }).map(function (k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request)
        .then(function (response) {
          if (response && response.ok) {
            var copy = response.clone();
            caches.open(CACHE_NAME).then(function (cache) { cache.put(event.request, copy); });
          }
          return response;
        })
        .catch(function () {
          if (event.request.mode === "navigate") return caches.match("./index.html");
        });
    })
  );
});
