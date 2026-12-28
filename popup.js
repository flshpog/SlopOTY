const options = document.getElementById("options");

for (const { key, label } of SOTY_OPTIONS) {
  const row = document.createElement("label");
  const box = document.createElement("input");
  box.type = "checkbox";
  box.setAttribute("role", "switch");
  box.dataset.key = key;
  row.append(label, box);
  options.append(row);
}

chrome.storage.sync.get(SOTY_DEFAULTS, (s) => {
  document.querySelectorAll("input").forEach((i) => (i.checked = s[i.dataset.key]));
  options.disabled = !s.enabled;
});

document.addEventListener("change", ({ target }) => {
  chrome.storage.sync.set({ [target.dataset.key]: target.checked });
  if (target.dataset.key === "enabled") options.disabled = !target.checked;
});
