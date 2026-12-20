/* Dashboard widgets adapted to the current Notebook app. */
(function () {
  const BASE_WIDGETS = [
    { id: "cashflow", type: "cashflow", title: "Cash flow", span: 8 },
    { id: "spending", type: "spending", title: "Spending by category", span: 4 },
    { id: "goals", type: "goals", title: "Savings goals", span: 4 },
    { id: "tasks", type: "tasks", title: "Tasks", span: 4 },
    { id: "notes", type: "notes", title: "Sticky notes", span: 4 }
  ];
  const WIDGETS = {
    cashflow: "Cash flow",
    spending: "Spending by category",
    tasks: "Tasks",
    notes: "Sticky notes",
    chart: "Custom chart",
    kpi: "KPI card",
    todos: "To-do list",
    goals: "Savings goals",
    credits: "Credits owed",
    recent_tx: "Recent transactions",
    scratchpad: "Quick notes",
    quick_actions: "Quick actions"
  };
  const PRESETS = ["overview", "finance", "productivity"];
  const SPANS = [3, 4, 6, 8, 12];
  let userId = null;
  let widgets = [];
  let activePreset = "overview";
  let editMode = false;
  let currentContext = null;
  let handlersBound = false;

  function uid() {
    return `widget-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    })[char]);
  }

  function storageKey() {
    return `notebook-dashboard-layout-${userId}`;
  }

  function normalizeWidgets(value) {
    if (!Array.isArray(value)) return null;
    const seen = new Set();
    return value.slice(0, 30).flatMap((item) => {
      if (!item || typeof item !== "object" || typeof item.id !== "string"
        || !/^[a-z0-9-]{1,80}$/i.test(item.id) || seen.has(item.id)) return [];
      const base = BASE_WIDGETS.find((widget) => widget.id === item.id);
      const type = base ? base.type : item.type;
      if (!Object.hasOwn(WIDGETS, type)) return [];
      seen.add(item.id);
      return [{
        id: item.id,
        type,
        title: typeof item.title === "string" ? item.title.slice(0, 60) : WIDGETS[type],
        span: SPANS.includes(Number(item.span)) ? Number(item.span) : 4,
        limit: Math.max(2, Math.min(15, Number(item.limit) || 5)),
        metric: ["balance", "income", "expenses", "savings", "pendingTasks", "activeGoals"].includes(item.metric)
          ? item.metric
          : "balance",
        source: item.source === "spending" ? "spending" : "cashflow",
        chartType: ["area", "line", "bar", "doughnut", "pie"].includes(item.chartType) ? item.chartType : "area"
      }];
    });
  }

  function save() {
    localStorage.setItem(storageKey(), JSON.stringify({ activePreset, widgets }));
  }

  function defaultWidgets() {
    return BASE_WIDGETS.map((widget) => ({ ...widget, limit: 5, metric: "balance", source: "cashflow", chartType: "area" }));
  }

  function makeWidget(type, options = {}) {
    return {
      id: options.id || uid(),
      type,
      title: options.title || WIDGETS[type] || "Widget",
      span: options.span || (type === "chart" ? 6 : type === "kpi" ? 3 : 4),
      limit: options.limit || 5,
      metric: options.metric || "balance",
      source: options.source || "cashflow",
      chartType: options.chartType || (type === "chart" ? "bar" : "area")
    };
  }

  function setPreset(preset) {
    if (!PRESETS.includes(preset)) return;
    activePreset = preset;
    if (preset === "overview") {
      widgets = defaultWidgets();
    } else if (preset === "finance") {
      widgets = [
        ...defaultWidgets().filter((widget) => ["cashflow", "spending"].includes(widget.id)),
        makeWidget("kpi", { title: "Net balance", metric: "balance", span: 3 }),
        makeWidget("kpi", { title: "Income", metric: "income", span: 3 }),
        makeWidget("recent_tx", { span: 6 })
      ];
    } else {
      widgets = [
        ...defaultWidgets().filter((widget) => ["tasks", "goals"].includes(widget.id)),
        makeWidget("credits"),
        makeWidget("quick_actions"),
        defaultWidgets().find((widget) => widget.id === "notes")
      ];
    }
    save();
    render(currentContext);
  }

  function init(id) {
    userId = id;
    editMode = false;
    let saved = null;
    try {
      saved = JSON.parse(localStorage.getItem(storageKey()) || "null");
    } catch (error) {
      console.error("Could not read the saved dashboard layout.", error);
    }
    const normalized = normalizeWidgets(saved?.widgets);
    widgets = normalized || defaultWidgets();
    activePreset = PRESETS.includes(saved?.activePreset) ? saved.activePreset : saved ? "" : "overview";
    bindHandlers();
    save();
    render(currentContext);
  }

  function bindHandlers() {
    if (handlersBound) return;
    handlersBound = true;
    const grid = document.querySelector(".dashboard-grid");
    const toolbar = document.querySelector(".dashboard-custom-toolbar");
    toolbar.addEventListener("click", (event) => {
      const presetButton = event.target.closest("[data-dashboard-preset]");
      if (presetButton) {
        setPreset(presetButton.dataset.dashboardPreset);
        return;
      }
      if (event.target.closest("#dashboard-edit-layout")) {
        editMode = !editMode;
        render(currentContext);
      }
    });
    toolbar.querySelector("#dashboard-add-widget").addEventListener("change", (event) => {
      const type = event.target.value;
      event.target.value = "";
      if (!Object.hasOwn(WIDGETS, type)) return;
      if (widgets.length >= 30) {
        window.alert("The dashboard can contain up to 30 widgets.");
        return;
      }
      activePreset = "";
      widgets.push(makeWidget(type));
      save();
      render(currentContext);
    });
    grid.addEventListener("click", (event) => {
      const button = event.target.closest("[data-widget-action]");
      if (button) {
        const index = widgets.findIndex((widget) => widget.id === button.dataset.widgetId);
        if (index < 0) return;
        const action = button.dataset.widgetAction;
        activePreset = "";
        if (action === "remove") widgets.splice(index, 1);
        if (action === "up" && index > 0) [widgets[index - 1], widgets[index]] = [widgets[index], widgets[index - 1]];
        if (action === "down" && index < widgets.length - 1) [widgets[index + 1], widgets[index]] = [widgets[index], widgets[index + 1]];
        save();
        render(currentContext);
        return;
      }
      const completeButton = event.target.closest("[data-complete-task]");
      if (completeButton) currentContext?.onCompleteTask(Number(completeButton.dataset.completeTask));
      const quickAction = event.target.closest("[data-dashboard-action]");
      if (quickAction) currentContext?.actions?.[quickAction.dataset.dashboardAction]?.();
    });
    grid.addEventListener("change", (event) => {
      const setting = event.target.closest("[data-widget-setting]");
      if (!setting) return;
      const widget = widgets.find((item) => item.id === setting.dataset.widgetId);
      if (!widget) return;
      activePreset = "";
      const key = setting.dataset.widgetSetting;
      if (key === "span") widget.span = Number(setting.value);
      if (key === "metric") widget.metric = setting.value;
      if (key === "limit") widget.limit = Math.max(2, Math.min(15, Number(setting.value) || 5));
      if (key === "source") {
        widget.source = setting.value;
        widget.chartType = setting.value === "spending" ? "doughnut" : "area";
      }
      if (key === "chartType") widget.chartType = setting.value;
      save();
      render(currentContext);
    });
  }

  function addTools(card, widget) {
    card.querySelector(".dashboard-widget-tools")?.remove();
    if (!editMode) return;
    const index = widgets.findIndex((item) => item.id === widget.id);
    const tools = document.createElement("div");
    tools.className = "dashboard-widget-tools";
    tools.innerHTML = `
      <div class="dashboard-widget-tool-row">
        <button type="button" data-widget-action="up" data-widget-id="${escapeHtml(widget.id)}" ${index === 0 ? "disabled" : ""} aria-label="Move earlier">Up</button>
        <button type="button" data-widget-action="down" data-widget-id="${escapeHtml(widget.id)}" ${index === widgets.length - 1 ? "disabled" : ""} aria-label="Move later">Down</button>
        <label>Width
          <select data-widget-setting="span" data-widget-id="${escapeHtml(widget.id)}" aria-label="Widget width">
            ${SPANS.map((span) => `<option value="${span}" ${widget.span === span ? "selected" : ""}>${span === 12 ? "Full" : `${span}/12`}</option>`).join("")}
          </select>
        </label>
        ${widget.type === "chart" ? `
          <label>Source
            <select data-widget-setting="source" data-widget-id="${escapeHtml(widget.id)}">
              <option value="cashflow" ${widget.source === "cashflow" ? "selected" : ""}>Cash flow</option>
              <option value="spending" ${widget.source === "spending" ? "selected" : ""}>Spending</option>
            </select>
          </label>
          <label>Style
            <select data-widget-setting="chartType" data-widget-id="${escapeHtml(widget.id)}">
              ${(widget.source === "spending" ? ["doughnut", "pie", "bar"] : ["area", "line", "bar"]).map((type) => `<option value="${type}" ${widget.chartType === type ? "selected" : ""}>${type}</option>`).join("")}
            </select>
          </label>
        ` : ""}
        ${["todos", "goals", "credits", "recent_tx"].includes(widget.type) ? `
          <label>Items
            <select data-widget-setting="limit" data-widget-id="${escapeHtml(widget.id)}">
              ${[3, 5, 8, 10, 15].map((limit) => `<option value="${limit}" ${widget.limit === limit ? "selected" : ""}>${limit}</option>`).join("")}
            </select>
          </label>
        ` : ""}
        ${widget.type === "kpi" ? `
          <label>Metric
            <select data-widget-setting="metric" data-widget-id="${escapeHtml(widget.id)}">
              ${Object.entries({ balance: "Balance", income: "Income", expenses: "Expenses", savings: "Savings", pendingTasks: "Pending tasks", activeGoals: "Active goals" }).map(([value, label]) => `<option value="${value}" ${widget.metric === value ? "selected" : ""}>${label}</option>`).join("")}
            </select>
          </label>
        ` : ""}
        <button type="button" class="dashboard-widget-remove" data-widget-action="remove" data-widget-id="${escapeHtml(widget.id)}">Remove</button>
      </div>
    `;
    card.append(tools);
  }

  function staticCard(widget) {
    return document.querySelector(`[data-dashboard-widget="${widget.id}"]`);
  }

  function createDynamicCard(widget) {
    const card = document.createElement("article");
    card.className = "chart-card dashboard-widget dashboard-custom-widget";
    card.dataset.customWidget = widget.id;
    card.innerHTML = `<div class="card-heading"><div><p>Dashboard</p><h2></h2></div></div><div class="custom-widget-body"></div>`;
    return card;
  }

  function renderWidgetBody(card, widget, context) {
    const body = card.querySelector(".custom-widget-body");
    const items = (value) => value.slice(0, widget.limit || 5);
    if (widget.type === "chart") {
      const canvas = document.createElement("canvas");
      if (widget.source === "spending") {
        canvas.className = "custom-spending-canvas";
        const categoryList = document.createElement("div");
        categoryList.className = "custom-chart-categories";
        const chartWrap = document.createElement("div");
        chartWrap.className = "custom-spending-chart";
        chartWrap.append(canvas);
        body.replaceChildren(chartWrap, categoryList);
        context.drawSpending(canvas, widget.chartType, categoryList);
      } else {
        canvas.className = "custom-widget-chart";
        canvas.height = 240;
        body.replaceChildren(canvas);
        context.drawCashflow(canvas, widget.chartType);
      }
    } else if (widget.type === "kpi") {
      const metric = context.metrics[widget.metric] || { label: "Balance", value: context.formatMoney(0) };
      body.innerHTML = `<div class="custom-kpi"><span>${escapeHtml(metric.label)}</span><strong>${escapeHtml(metric.value)}</strong></div>`;
    } else if (widget.type === "todos") {
      const pending = items(context.tasks.filter((task) => !task.done));
      body.innerHTML = pending.length
        ? pending.map((task) => {
          const index = context.tasks.indexOf(task);
          return `<div class="custom-list-row"><button type="button" class="custom-task-check" data-complete-task="${index}" aria-label="Complete ${escapeHtml(task.name)}"></button><span>${escapeHtml(task.name)}</span><small>${escapeHtml(task.dueDate ? context.formatDate(task.dueDate) : "No due date")}</small></div>`;
        }).join("")
        : `<p class="custom-empty">No pending tasks.</p>`;
    } else if (widget.type === "goals") {
      const goals = items(context.goals);
      body.innerHTML = goals.length
        ? goals.map((goal) => {
          const percent = goal.target > 0 ? Math.round(goal.current / goal.target * 100) : 0;
          return `<div class="custom-progress-row"><div><span>${escapeHtml(goal.name)}</span><strong>${percent}%</strong></div><div class="custom-progress"><span style="width:${Math.min(percent, 100)}%"></span></div></div>`;
        }).join("")
        : `<p class="custom-empty">No savings goals yet.</p>`;
    } else if (widget.type === "credits") {
      const pending = items(context.credits.map((credit) => ({
        ...credit,
        balance: Math.max(0, Number(credit.amount) - (credit.returns || []).reduce((total, item) => total + Number(item.amount || 0), 0))
      })).filter((credit) => credit.balance > 0));
      body.innerHTML = pending.length
        ? pending.map((credit) => `<div class="custom-list-row"><span>${escapeHtml(credit.name)}</span><strong>${escapeHtml(context.formatMoney(credit.balance, credit.currency || "AED"))}</strong></div>`).join("")
        : `<p class="custom-empty">No outstanding credits.</p>`;
    } else if (widget.type === "recent_tx") {
      const transactions = items([...context.transactions].sort((a, b) => String(b.dateISO || "").localeCompare(String(a.dateISO || ""))));
      body.innerHTML = transactions.length
        ? transactions.map((item) => {
          const positive = ["Income", "Savings", "Transfer"].includes(item.type);
          const sign = item.type === "Expense" ? "-" : ["Income", "Savings"].includes(item.type) ? "+" : "";
          return `<div class="custom-list-row"><span>${escapeHtml(item.name || item.category || "Transaction")}<small>${escapeHtml(item.date || item.dateISO || "")}</small></span><strong class="${positive ? "amount-income" : "amount-expense"}">${sign}${escapeHtml(context.formatMoney(Math.abs(Number(item.amount) || 0), item.currency || "AED"))}</strong></div>`;
        }).join("")
        : `<p class="custom-empty">No transactions recorded.</p>`;
    } else if (widget.type === "scratchpad") {
      const key = `notebook-dashboard-scratchpad-${userId}-${widget.id}`;
      let note = "";
      try {
        note = localStorage.getItem(key) || "";
      } catch (error) {
        console.error("Could not read the dashboard quick note.", error);
      }
      body.innerHTML = `<textarea class="dashboard-scratchpad" aria-label="Quick note" placeholder="Jot down a reminder...">${escapeHtml(note)}</textarea>`;
      const textarea = body.querySelector("textarea");
      let timer;
      textarea.addEventListener("input", () => {
        clearTimeout(timer);
        timer = setTimeout(() => localStorage.setItem(key, textarea.value), 300);
      });
    } else if (widget.type === "quick_actions") {
      body.innerHTML = `
        <div class="custom-quick-actions">
          <button type="button" data-dashboard-action="transaction">Add transaction</button>
          <button type="button" data-dashboard-action="task">New task</button>
          <button type="button" data-dashboard-action="goal">New goal</button>
          <button type="button" data-dashboard-action="credit">Log credit</button>
          <button type="button" data-dashboard-action="note">New note</button>
        </div>`;
    }
  }

  function render(context) {
    if (context) currentContext = context;
    const grid = document.querySelector(".dashboard-grid");
    const toolbar = document.querySelector(".dashboard-custom-toolbar");
    if (!grid || !toolbar || !userId || !currentContext) return;
    toolbar.querySelectorAll("[data-dashboard-preset]").forEach((button) => {
      button.classList.toggle("active", activePreset === button.dataset.dashboardPreset);
    });
    const editButton = toolbar.querySelector("#dashboard-edit-layout");
    editButton.textContent = editMode ? "Finish editing" : "Edit layout";
    editButton.classList.toggle("active", editMode);

    grid.querySelectorAll(".dashboard-custom-widget, .dashboard-widget-tools").forEach((item) => {
      if (item.classList.contains("dashboard-custom-widget")) item.remove();
      else item.remove();
    });
    const baseIds = new Set(BASE_WIDGETS.map((widget) => widget.id));
    grid.querySelectorAll("[data-dashboard-widget]").forEach((card) => {
      card.hidden = true;
      card.classList.remove(...SPANS.map((span) => `dashboard-span-${span}`));
    });
    widgets.forEach((widget) => {
      let card = baseIds.has(widget.id) ? staticCard(widget) : grid.querySelector(`[data-custom-widget="${widget.id}"]`);
      if (!card) card = createDynamicCard(widget);
      card.hidden = currentContext.enabledWidgets?.[widget.id] === false;
      card.classList.add(`dashboard-span-${widget.span}`);
      if (!baseIds.has(widget.id)) {
        card.querySelector(".card-heading h2").textContent = widget.title;
        renderWidgetBody(card, widget, currentContext);
      }
      addTools(card, widget);
      grid.append(card);
      if (!card.hidden && widget.id === "cashflow") currentContext.redrawCashflow?.();
      if (!card.hidden && widget.id === "spending") currentContext.redrawSpending?.();
    });
    grid.querySelectorAll(".dashboard-chart-instance").forEach((card) => {
      card.hidden = false;
      card.classList.add("dashboard-span-6");
      grid.append(card);
    });
  }

  window.NotebookDashboard = { init, render };
  window.dispatchEvent(new Event("notebook-dashboard-ready"));
})();
