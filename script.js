"use strict";

const STORAGE_KEYS = Object.freeze({
  settings: "cleanDeco.settings.v1",
  history: "cleanDeco.history.v1"
});

const DEFAULTS = Object.freeze({
  inflation: "0",
  margin: "30"
});

const COMPARISON_THRESHOLD = 3;
const formatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});
const percentageFormatter = new Intl.NumberFormat("es-AR", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});

const elements = {
  form: document.querySelector("#calculator-form"),
  productName: document.querySelector("#product-name"),
  productCost: document.querySelector("#product-cost"),
  productQuantity: document.querySelector("#product-quantity"),
  competitorPrice: document.querySelector("#competitor-price"),
  competitorQuantity: document.querySelector("#competitor-quantity"),
  inflation: document.querySelector("#inflation"),
  margin: document.querySelector("#margin"),
  saveCalculation: document.querySelector("#save-calculation"),
  formStatus: document.querySelector("#form-status"),
  resultsEmpty: document.querySelector("#results-empty"),
  resultsContent: document.querySelector("#results-content"),
  resultsState: document.querySelector("#results-state"),
  calculatorView: document.querySelector("#calculator-view"),
  historyView: document.querySelector("#history-view"),
  navButtons: document.querySelectorAll(".nav-button"),
  historyList: document.querySelector("#history-list"),
  historyEmpty: document.querySelector("#history-empty"),
  historyStatus: document.querySelector("#history-status"),
  clearHistory: document.querySelector("#clear-history"),
  offlineStatus: document.querySelector("#offline-status"),
  resultFields: {
    suggestedAdjusted: document.querySelector("#suggested-price-adjusted"),
    costPerLiter: document.querySelector("#cost-per-liter"),
    competitorPricePerLiter: document.querySelector("#competitor-price-per-liter"),
    suggestedPrice: document.querySelector("#suggested-price"),
    profitCurrency: document.querySelector("#profit-currency"),
    profitPercentage: document.querySelector("#profit-percentage"),
    actualMargin: document.querySelector("#actual-margin"),
    differencePercentage: document.querySelector("#difference-percentage"),
    comparisonMarker: document.querySelector("#comparison-marker"),
    competitivenessCopy: document.querySelector("#competitiveness-copy"),
    priceContext: document.querySelector("#price-context")
  }
};

const numericFields = Object.freeze([
  "productCost",
  "productQuantity",
  "competitorPrice",
  "competitorQuantity",
  "inflation",
  "margin"
]);

let currentCalculation = null;
let updateQueued = false;
let history = loadHistory();

/** Safely reads a saved JSON object without exposing storage errors to the user. */
function readStoredObject(key, fallback) {
  try {
    const storedValue = localStorage.getItem(key);
    return storedValue ? JSON.parse(storedValue) : fallback;
  } catch {
    return fallback;
  }
}

/** Persists compact JSON values while retaining app functionality if storage is unavailable. */
function writeStoredObject(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    elements.formStatus.textContent = "No se pudo guardar en este navegador.";
  }
}

/** Restores the latest form values, including the required saved settings. */
function restoreSettings() {
  const saved = readStoredObject(STORAGE_KEYS.settings, {});
  elements.productName.value = saved.productName ?? "";
  elements.productCost.value = saved.productCost ?? "";
  elements.productQuantity.value = saved.productQuantity ?? "";
  elements.competitorPrice.value = saved.competitorPrice ?? "";
  elements.competitorQuantity.value = saved.competitorQuantity ?? "";
  elements.inflation.value = saved.inflation ?? DEFAULTS.inflation;
  elements.margin.value = saved.margin ?? DEFAULTS.margin;
}

/** Saves form state as the employee types, so settings survive reopening the app. */
function saveSettings() {
  const settings = {
    productName: elements.productName.value.trim(),
    productCost: elements.productCost.value.trim(),
    productQuantity: elements.productQuantity.value.trim(),
    competitorPrice: elements.competitorPrice.value.trim(),
    competitorQuantity: elements.competitorQuantity.value.trim(),
    inflation: elements.inflation.value.trim(),
    margin: elements.margin.value.trim()
  };
  writeStoredObject(STORAGE_KEYS.settings, settings);
}

/** Converts local comma decimals to numbers, rejecting any other text. */
function parseLocalNumber(rawValue) {
  const normalized = rawValue.trim().replace(/\s/g, "").replace(",", ".");
  if (!normalized || !/^(?:\d+\.?\d*|\.\d+)$/.test(normalized)) return null;
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

/** Returns all values and field-level messages needed to draw the calculation. */
function readAndValidateForm() {
  const values = {};
  const errors = {};

  numericFields.forEach((fieldName) => {
    const value = parseLocalNumber(elements[fieldName].value);
    values[fieldName] = value;
    if (value === null) errors[fieldName] = "Ingresá un número válido.";
  });

  if (values.productCost !== null && values.productCost < 0) errors.productCost = "El costo no puede ser negativo.";
  if (values.productQuantity !== null && values.productQuantity <= 0) errors.productQuantity = "La cantidad debe ser mayor que cero.";
  if (values.competitorPrice !== null && values.competitorPrice <= 0) errors.competitorPrice = "El precio debe ser mayor que cero para comparar.";
  if (values.competitorQuantity !== null && values.competitorQuantity <= 0) errors.competitorQuantity = "La cantidad debe ser mayor que cero.";
  if (values.inflation !== null && values.inflation < 0) errors.inflation = "La inflación no puede ser negativa.";
  if (values.margin !== null && values.margin < 0) errors.margin = "El margen no puede ser negativo.";
  if (values.margin !== null && values.margin >= 100) errors.margin = "El margen debe ser menor al 100%.";

  return { values, errors };
}

/** Shows concise validation guidance directly underneath each affected field. */
function renderErrors(errors) {
  numericFields.forEach((fieldName) => {
    const errorElement = document.querySelector(`#${elements[fieldName].id}-error`);
    const hasValue = elements[fieldName].value.trim().length > 0;
    const wasTouched = elements[fieldName].dataset.touched === "true";
    const message = hasValue || wasTouched ? errors[fieldName] ?? "" : "";
    elements[fieldName].setAttribute("aria-invalid", String(Boolean(message)));
    errorElement.textContent = message;
  });
}

/** Computes prices using sale-price margin, with inflation applied to cost and price alike. */
function calculatePrices(values) {
  const inflationMultiplier = 1 + values.inflation / 100;
  const targetMargin = values.margin / 100;
  const adjustedCost = values.productCost * inflationMultiplier;
  const suggestedPrice = values.productCost / (1 - targetMargin);
  const suggestedPriceAdjusted = adjustedCost / (1 - targetMargin);
  const costPerLiter = values.productCost / values.productQuantity;
  const competitorPricePerLiter = values.competitorPrice / values.competitorQuantity;
  const competitorEquivalentPrice = competitorPricePerLiter * values.productQuantity;
  const profitCurrency = suggestedPriceAdjusted - adjustedCost;
  const profitPercentage = adjustedCost === 0 ? 0 : (profitCurrency / adjustedCost) * 100;
  const actualMargin = suggestedPriceAdjusted === 0 ? 0 : (profitCurrency / suggestedPriceAdjusted) * 100;
  const differencePercentage = ((suggestedPriceAdjusted - competitorEquivalentPrice) / competitorEquivalentPrice) * 100;

  return {
    adjustedCost,
    suggestedPrice,
    suggestedPriceAdjusted,
    costPerLiter,
    competitorPricePerLiter,
    competitorEquivalentPrice,
    profitCurrency,
    profitPercentage,
    actualMargin,
    differencePercentage
  };
}

/** Maps the calculated comparison to a restrained status and marker position. */
function getCompetitiveness(differencePercentage) {
  if (differencePercentage < -COMPARISON_THRESHOLD) {
    return { label: "Más barato", detail: "Tu precio ajustado queda por debajo del equivalente de la competencia.", markerPosition: 17 };
  }
  if (differencePercentage > COMPARISON_THRESHOLD) {
    return { label: "Más caro", detail: "Tu precio ajustado queda por encima del equivalente de la competencia.", markerPosition: 83 };
  }
  return { label: "Similar", detail: "Tu precio ajustado está muy cerca del equivalente de la competencia.", markerPosition: 50 };
}

function formatCurrency(value) {
  return formatter.format(value).replace("ARS", "$ ");
}

function formatPercentage(value, includeSign = false) {
  const sign = includeSign && value > 0 ? "+" : "";
  return `${sign}${percentageFormatter.format(value)}%`;
}

/** Renders all derived values from a single calculation object. */
function renderResults(calculation) {
  const fields = elements.resultFields;
  const competitiveness = getCompetitiveness(calculation.differencePercentage);
  fields.suggestedAdjusted.textContent = formatCurrency(calculation.suggestedPriceAdjusted);
  fields.costPerLiter.textContent = formatCurrency(calculation.costPerLiter);
  fields.competitorPricePerLiter.textContent = formatCurrency(calculation.competitorPricePerLiter);
  fields.suggestedPrice.textContent = formatCurrency(calculation.suggestedPrice);
  fields.profitCurrency.textContent = formatCurrency(calculation.profitCurrency);
  fields.profitPercentage.textContent = formatPercentage(calculation.profitPercentage);
  fields.actualMargin.textContent = formatPercentage(calculation.actualMargin);
  fields.differencePercentage.textContent = `${formatPercentage(calculation.differencePercentage, true)} · ${competitiveness.label}`;
  fields.comparisonMarker.style.left = `${competitiveness.markerPosition}%`;
  fields.competitivenessCopy.textContent = competitiveness.detail;
  fields.priceContext.textContent = "por envase · con inflación incluida";
  elements.resultsEmpty.hidden = true;
  elements.resultsContent.hidden = false;
  elements.resultsState.textContent = "Actualizado";
  elements.resultsState.classList.add("is-ready");
}

/** Clears calculation output whenever a form value is incomplete or invalid. */
function clearResults() {
  currentCalculation = null;
  elements.saveCalculation.disabled = true;
  elements.resultsEmpty.hidden = false;
  elements.resultsContent.hidden = true;
  elements.resultsState.textContent = "Esperando datos";
  elements.resultsState.classList.remove("is-ready");
}

/** Runs validation and calculation in one scheduled visual update. */
function updateCalculation() {
  const { values, errors } = readAndValidateForm();
  renderErrors(errors);
  if (Object.keys(errors).length > 0) {
    clearResults();
    return;
  }
  currentCalculation = calculatePrices(values);
  elements.saveCalculation.disabled = false;
  renderResults(currentCalculation);
}

/** Queues one frame at a time to keep typing smooth on lower-powered devices. */
function scheduleUpdate() {
  if (updateQueued) return;
  updateQueued = true;
  window.requestAnimationFrame(() => {
    updateQueued = false;
    updateCalculation();
  });
}

/** Loads only well-formed history records and keeps newest entries first. */
function loadHistory() {
  const stored = readStoredObject(STORAGE_KEYS.history, []);
  return Array.isArray(stored) ? stored.filter((item) => item && typeof item.id === "string" && typeof item.createdAt === "string").slice(0, 100) : [];
}

function persistHistory() {
  writeStoredObject(STORAGE_KEYS.history, history);
}

function createId() {
  return window.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Stores the exact result shown to the employee, preserving its timestamp and product name. */
function saveCalculation() {
  if (!currentCalculation) return;
  const competitiveness = getCompetitiveness(currentCalculation.differencePercentage);
  history.unshift({
    id: createId(),
    createdAt: new Date().toISOString(),
    productName: elements.productName.value.trim(),
    suggestedPriceAdjusted: currentCalculation.suggestedPriceAdjusted,
    differencePercentage: currentCalculation.differencePercentage,
    competitiveness: competitiveness.label
  });
  history = history.slice(0, 100);
  persistHistory();
  renderHistory();
  elements.formStatus.textContent = "Cálculo guardado en el historial.";
}

/** Formats history without inserting employee-entered text as HTML. */
function renderHistory() {
  elements.historyList.replaceChildren();
  elements.historyEmpty.hidden = history.length > 0;
  elements.clearHistory.disabled = history.length === 0;
  if (history.length === 0) return;

  const dateFormatter = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeStyle: "short" });
  const fragment = document.createDocumentFragment();
  history.forEach((item) => {
    const record = document.createElement("article");
    record.className = "history-item";
    const content = document.createElement("div");
    const meta = document.createElement("p");
    meta.className = "history-meta";
    meta.textContent = dateFormatter.format(new Date(item.createdAt));
    const name = document.createElement("h2");
    name.className = "history-name";
    name.textContent = item.productName || "Producto sin nombre";
    const price = document.createElement("p");
    price.className = "history-price";
    price.textContent = formatCurrency(item.suggestedPriceAdjusted);
    const details = document.createElement("small");
    details.textContent = `${formatPercentage(item.differencePercentage, true)} · ${item.competitiveness}`;
    price.append(details);
    const removeButton = document.createElement("button");
    removeButton.className = "history-delete";
    removeButton.type = "button";
    removeButton.dataset.historyId = item.id;
    removeButton.setAttribute("aria-label", `Eliminar cálculo: ${item.productName || "producto sin nombre"}`);
    removeButton.textContent = "Eliminar";
    content.append(meta, name, price);
    record.append(content, removeButton);
    fragment.append(record);
  });
  elements.historyList.append(fragment);
}

function deleteHistoryRecord(id) {
  history = history.filter((item) => item.id !== id);
  persistHistory();
  renderHistory();
  elements.historyStatus.textContent = "Registro eliminado.";
}

/** Uses an inline two-step confirmation rather than a disruptive browser dialog. */
function handleClearHistory() {
  if (elements.clearHistory.dataset.confirming !== "true") {
    elements.clearHistory.dataset.confirming = "true";
    elements.clearHistory.textContent = "Confirmar borrado";
    elements.clearHistory.classList.add("button-danger");
    elements.historyStatus.textContent = "Volvé a tocar para borrar todos los registros.";
    return;
  }
  history = [];
  persistHistory();
  elements.clearHistory.dataset.confirming = "false";
  elements.clearHistory.textContent = "Borrar todo";
  elements.clearHistory.classList.remove("button-danger");
  renderHistory();
  elements.historyStatus.textContent = "Historial eliminado.";
}

/** Switches screens while keeping keyboard focus in a useful place. */
function switchView(viewName) {
  const isCalculator = viewName === "calculator";
  elements.calculatorView.hidden = !isCalculator;
  elements.historyView.hidden = isCalculator;
  elements.navButtons.forEach((button) => {
    const active = button.dataset.view === viewName;
    button.classList.toggle("is-active", active);
    button.toggleAttribute("aria-current", active);
  });
  if (!isCalculator) document.querySelector("#history-title").focus?.();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function updateConnectionStatus() {
  const online = navigator.onLine;
  elements.offlineStatus.textContent = online ? "Listo para usar" : "Sin conexión";
  elements.offlineStatus.classList.toggle("is-online", online);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator && window.location.protocol !== "file:") {
    navigator.serviceWorker.register("./sw.js").catch(() => {
      elements.offlineStatus.textContent = "Modo local";
    });
  }
}

function bindEvents() {
  elements.form.addEventListener("input", (event) => {
    if (numericFields.includes(event.target.name)) event.target.dataset.touched = "true";
    elements.formStatus.textContent = "";
    saveSettings();
    scheduleUpdate();
  });
  elements.form.addEventListener("focusout", (event) => {
    if (numericFields.includes(event.target.name)) {
      event.target.dataset.touched = "true";
      scheduleUpdate();
    }
  });
  elements.saveCalculation.addEventListener("click", saveCalculation);
  elements.historyList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-history-id]");
    if (button) deleteHistoryRecord(button.dataset.historyId);
  });
  elements.clearHistory.addEventListener("click", handleClearHistory);
  elements.navButtons.forEach((button) => button.addEventListener("click", () => switchView(button.dataset.view)));
  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);
}

function initializeApp() {
  restoreSettings();
  bindEvents();
  renderHistory();
  updateConnectionStatus();
  updateCalculation();
  registerServiceWorker();
}

initializeApp();
