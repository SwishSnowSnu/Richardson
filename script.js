"use strict";

function escapeHtml(str) {
  if (str === null || str === undefined) return "N/A";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmt(n) {
  if (n === null || n === undefined || (typeof n === "number" && isNaN(n))) {
    return "N/A";
  }
  return Number(n).toFixed(5);
}

function fmtExp(n, digits) {
  if (n === null || n === undefined) return "N/A";
  digits = digits || 5;
  return Number(n).toExponential(digits);
}

function fmtFixed(n, places) {
  if (n === null || n === undefined) return "N/A";
  places = places || 5;
  return Number(n).toFixed(places);
}

(function initTheme() {
  const saved = localStorage.getItem("theme") || "dark";
  document.documentElement.setAttribute("data-theme", saved);
})();

function toggleTheme() {
  const html  = document.documentElement;
  const next  = html.getAttribute("data-theme") === "dark" ? "light" : "dark";
  html.setAttribute("data-theme", next);
  localStorage.setItem("theme", next);
}

function toggleNav() {
  const links = document.getElementById("navLinks");
  if (links) links.classList.toggle("open");
}

(function wireUI() {
  var themeBtn = document.getElementById("themeToggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () { toggleTheme(); });
  }

  var burger = document.getElementById("hamburger");
  if (burger) {
    burger.addEventListener("click", function () {
      var links = document.getElementById("navLinks");
      if (!links) return;
      links.classList.toggle("open");
      burger.setAttribute(
        "aria-expanded",
        links.classList.contains("open") ? "true" : "false"
      );
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach(function (a) {
    a.addEventListener("click", function (e) {
      var href = a.getAttribute("href");
      var target = href ? document.querySelector(href) : null;
      if (!target) return;
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      var links = document.getElementById("navLinks");
      if (links) links.classList.remove("open");
    });
  });

  document.querySelectorAll(".quick-fn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var expr = btn.getAttribute("data-expr");
      if (expr) insertFunction(expr);
    });

    btn.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        var expr = btn.getAttribute("data-expr");
        if (expr) insertFunction(expr);
      }
    });
  });

  var calcBtn = document.getElementById("calcBtn");
  if (calcBtn) {
    calcBtn.addEventListener("click", function () { calculate(); });
  }

  ["exprInput", "xInput", "hInput"].forEach(function (id) {
    var el = document.getElementById(id);
    if (!el) return;

    el.addEventListener("keydown", function (e) {
      if (e.key === "Enter") calculate();
    });

    el.addEventListener("input", function () {
      clearFieldError(id, id.replace("Input", "Error"));
    });
  });
}());

function insertFunction(expr) {
  const inp = document.getElementById("exprInput");
  if (!inp) return;
  inp.value = expr;
  inp.focus();
  clearFieldError("exprInput", "exprError");
}

function showFieldError(inputId, errorId, msg) {
  const inp = document.getElementById(inputId);
  const err = document.getElementById(errorId);

  if (inp) inp.classList.add("input-error");

  if (err) {
    err.textContent = msg;
    err.classList.add("visible");
  }
}

function clearFieldError(inputId, errorId) {
  const inp = document.getElementById(inputId);
  const err = document.getElementById(errorId);

  if (inp) inp.classList.remove("input-error");

  if (err) {
    err.textContent = "";
    err.classList.remove("visible");
  }
}

function clearAllErrors() {
  [["exprInput", "exprError"], ["xInput", "xError"], ["hInput", "hError"]]
    .forEach(function (pair) {
      clearFieldError(pair[0], pair[1]);
    });
}

var _lastCalcTime = 0;
var CALC_COOLDOWN_MS = 500;

function calculate() {
  clearAllErrors();

  const now = Date.now();
  if (now - _lastCalcTime < CALC_COOLDOWN_MS) return;
  _lastCalcTime = now;

  const expr = (document.getElementById("exprInput").value || "").trim();
  const xVal = (document.getElementById("xInput").value || "").trim();
  const hVal = (document.getElementById("hInput").value || "").trim();

  let valid = true;

  if (!expr) {
    showFieldError("exprInput", "exprError", "Function is required.");
    valid = false;
  }

  if (!xVal) {
    showFieldError("xInput", "xError", "x value is required.");
    valid = false;
  }

  if (!hVal) {
    showFieldError("hInput", "hError", "Step size is required.");
    valid = false;
  } else if (parseFloat(hVal) === 0) {
    showFieldError("hInput", "hError", "h cannot be zero.");
    valid = false;
  }

  if (!valid) return;

  const btn = document.getElementById("calcBtn");

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Computing…';

  showResultLoading();

  fetch("/calculate", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      expr: expr,
      x_val: xVal,
      h_val: hVal,
      plot: true
    })
  })
    .then(function (resp) {
      return resp.json().then(function (d) {
        return {
          status: resp.status,
          data: d
        };
      });
    })
    .then(function (res) {
      btn.disabled = false;
      btn.innerHTML = "⟨ Calculate ⟩";

      const d = res.data;

      if (!d.ok) {
        const errs = d.errors || {};

        if (errs.expr) {
          showFieldError("exprInput", "exprError", errs.expr);
        }

        if (errs.x_val) {
          showFieldError("xInput", "xError", errs.x_val);
        }

        if (errs.h_val) {
          showFieldError("hInput", "hError", errs.h_val);
        }

        const generalMsg =
          errs.general || "Please fix the errors above and try again.";

        if (!errs.expr && !errs.x_val && !errs.h_val) {
          showResultError(generalMsg);
        } else {
          showResultError("Please fix the highlighted fields above.");
        }

        return;
      }

      window._lastResult = d;
      renderResult(d);
    })
    .catch(function (err) {
      btn.disabled = false;
      btn.innerHTML = "⟨ Calculate ⟩";

      showResultError(
        "Network error — please check your connection and try again."
      );

      console.error("[Richardson] fetch error:", err);
    });
}

function makeMetric(label, value, extra) {
  const div = document.createElement("div");
  div.className = "metric" + (extra ? " " + extra : "");

  const lbl = document.createElement("div");
  lbl.className = "m-label";
  lbl.textContent = label;

  const val = document.createElement("div");
  val.className = "m-value";
  val.textContent = value;

  div.appendChild(lbl);
  div.appendChild(val);

  return div;
}

function makeWarning(msg) {
  const div = document.createElement("div");
  div.className = "warn-box";

  const icon = document.createElement("span");
  icon.textContent = "⚠ ";
  icon.setAttribute("aria-hidden", "true");

  const text = document.createElement("span");
  text.textContent = msg;

  div.appendChild(icon);
  div.appendChild(text);

  return div;
}

function renderResult(d) {
  const panel = document.getElementById("resultPanel");
  if (!panel) return;

  while (panel.firstChild) {
    panel.removeChild(panel.firstChild);
  }

  const title = document.createElement("h3");
  title.textContent = "Computation Results";

  panel.appendChild(title);

  const scroll = document.createElement("div");
  scroll.className = "result-scroll fade-in";

  panel.appendChild(scroll);

  if (d.numerical_warnings && d.numerical_warnings.length > 0) {
    d.numerical_warnings.forEach(function (w) {
      scroll.appendChild(makeWarning(w));
    });
  }

  if (
    d.h_recommended &&
    Math.abs(d.h_recommended - d.h) / (d.h_recommended + 1e-300) > 0.5
  ) {
    const hint = document.createElement("div");
    hint.className = "hint-box";

    hint.textContent =
      "Tip: Optimal step size for this function is approximately h ≈ " +
      Number(d.h_recommended).toExponential(1) +
      ". Try it for best accuracy.";

    scroll.appendChild(hint);
  }

  const funcRow = document.createElement("div");
  funcRow.className = "func-display";

  const funcLabel = document.createElement("span");
  funcLabel.className = "func-label";
  funcLabel.textContent = "f(x) = ";

  funcRow.appendChild(funcLabel);

  const funcTex = document.createElement("span");
  funcTex.className = "func-tex";
  funcTex.textContent =
    "\\(" + (d.f_latex || escapeHtml(d.expr_str)) + "\\)";

  funcRow.appendChild(funcTex);

  const dfTex = document.createElement("span");
  dfTex.className = "func-label";
  dfTex.textContent = "\u00a0\u00a0\u00a0f\u2032(x) = ";

  funcRow.appendChild(dfTex);

  const dfTexVal = document.createElement("span");
  dfTexVal.className = "func-tex";
  dfTexVal.textContent = "\\(" + (d.df_latex || "?") + "\\)";

  funcRow.appendChild(dfTexVal);

  scroll.appendChild(funcRow);

  const grid = document.createElement("div");
  grid.className = "metrics-grid";

  grid.appendChild(
    makeMetric("D(h) — Central diff. at h", fmt(d.d_h))
  );

  grid.appendChild(
    makeMetric("D(h/2) — Central diff. at h/2", fmt(d.d_h2))
  );

  grid.appendChild(
    makeMetric(
      "Richardson Extrapolation  R",
      fmt(d.richardson),
      "highlight"
    )
  );

  grid.appendChild(
    makeMetric(
      "Exact  f\u2032(x)",
      d.exact !== null ? fmt(d.exact) : "N/A"
    )
  );

  grid.appendChild(
    makeMetric(
      "|R \u2212 f\u2032(x)|  Abs. error",
      d.abs_error !== null ? fmtExp(d.abs_error) : "N/A"
    )
  );

  grid.appendChild(
    makeMetric(
      "Relative error  (%)",
      d.rel_error !== null
        ? fmtFixed(d.rel_error, 5) + " %"
        : "N/A"
    )
  );

  grid.appendChild(
    makeMetric(
      "Error bound estimate",
      d.error_bound !== null
        ? fmtExp(d.error_bound)
        : "N/A"
    )
  );

  grid.appendChild(
    makeMetric(
      "Observed convergence order",
      d.convergence_order !== null
        ? fmtFixed(d.convergence_order, 2) +
            "  (expected ≈ 2.00)"
        : "N/A"
    )
  );

  scroll.appendChild(grid);

  if (
    d.abs_error !== null &&
    d.cd_abs_error !== null &&
    d.abs_error > 0 &&
    d.cd_abs_error > 0
  ) {
    const factor = d.cd_abs_error / d.abs_error;

    const imp = document.createElement("div");
    imp.className = "improvement-box";

    const impText = document.createElement("span");

    impText.textContent =
      "Richardson is " +
      factor.toFixed(0) +
      "× more accurate than the central-difference formula for this h.";

    imp.appendChild(impText);
    scroll.appendChild(imp);
  }

  scroll.appendChild(buildStepsAccordion(d));

  if (d.tableau) {
    scroll.appendChild(buildTableauSection(d));
  }

  if (d.d2_rich !== null && d.d2_rich !== undefined) {
    scroll.appendChild(buildSecondDerivSection(d));
  }

  if (d.plot_uri) {
    const plotWrap = document.createElement("div");
    plotWrap.className = "plot-container";

    const img = document.createElement("img");

    img.src = d.plot_uri;

    img.alt =
      "Plot of f(x) with exact tangent, Richardson tangent, and evaluation points";

    plotWrap.appendChild(img);
    scroll.appendChild(plotWrap);
  }

  scroll.appendChild(buildActionBar(d));

  if (window.MathJax && window.MathJax.typesetPromise) {
    MathJax.typesetPromise([panel]).catch(function () {});
  }
}