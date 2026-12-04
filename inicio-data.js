const d = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
const el = document.getElementById("dataHoje");
if (el) el.textContent = d.charAt(0).toUpperCase() + d.slice(1);
