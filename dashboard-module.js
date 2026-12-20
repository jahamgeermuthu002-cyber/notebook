/* NoTeBooK — Dynamic Customizable Dashboard Module */
window.NB = window.NB || {};

(function () {
  let editMode = false;
  let dragId = null;

  const WIDGET_LIBRARY = [
    { type: 'chart', icon: 'chartBar', title: 'Custom Chart', desc: '14 chart types, 6 palettes, live data & full controls' },
    { type: 'kpi', icon: 'trendingUp', title: 'KPI Stat Card', desc: 'Highlight any metric across Finance, Tasks, Goals & more' },
    { type: 'todos', icon: 'checkSquare', title: 'To-Do Focus List', desc: 'View & check off pending tasks directly' },
    { type: 'goals', icon: 'target', title: 'Active Goals', desc: 'Track step-by-step progress bars' },
    { type: 'credits', icon: 'handshake', title: 'Credit Reminders', desc: 'Outstanding amounts & due dates' },
    { type: 'recent_tx', icon: 'wallet', title: 'Recent Transactions', desc: 'Latest income and expenses' },
    { type: 'hobbies', icon: 'sparkles', title: 'Hobby Progress', desc: 'Weekly hours vs target' },
    { type: 'scratchpad', icon: 'note', title: 'Quick Notes', desc: 'Auto-saved personal scratchpad' },
    { type: 'quick_actions', icon: 'plus', title: 'Quick Actions', desc: 'One-tap shortcuts to add items' },
  ];

  const PRESETS = [
    { id: 'overview', label: 'Overview' },
    { id: 'finance', label: 'Finance Focus' },
    { id: 'productivity', label: 'Goals & Hobbies' },
  ];

  function formatMetricValue(def, val) {
    if (!def) return String(val ?? 0);
    if (def.format === 'money') return NB.fmtMoney(val);
    if (def.format === 'pct') return `${Math.round(val)}%`;
    if (def.format === 'hrs') return `${Math.round(val * 10) / 10} hrs`;
    return String(val ?? 0);
  }

  function renderWidgetContent(w, bodyEl) {
    const s = NB.state;
    const metrics = NB.getMetrics();

    if (w.type === 'kpi') {
      const def = NB.METRIC_DEFS.find((m) => m.id === w.metric) || NB.METRIC_DEFS[0];
      const val = metrics[def.id];
      const col = w.color || '#4F46E5';
      bodyEl.innerHTML = `
        <div class="kpi-widget-body">
          <div class="flex items-center justify-between">
            <span class="stat-label">${NB.esc(w.title || def.label)}</span>
            <span class="stat-icon" style="background:${col}1f;color:${col}">${NB.icon(def.icon)}</span>
          </div>
          <div class="kpi-big">${NB.esc(formatMetricValue(def, val))}</div>
          <div class="stat-meta">${NB.esc(w.subtitle || def.hint)}</div>
        </div>
      `;
      return;
    }

    if (w.type === 'chart') {
      const host = document.createElement('div');
      host.className = 'widget-chart-host';
      bodyEl.innerHTML = '';
      bodyEl.appendChild(host);
      NB.renderChart(host, w.chart || {});
      return;
    }

    if (w.type === 'todos') {
      const open = s.todos.filter((t) => !t.done).slice(0, w.limit || 5);
      if (!open.length) {
        bodyEl.innerHTML = `<div class="chart-empty">${NB.icon('check')}<span>All caught up! No pending to-dos.</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="item-list">` + open.map((t) => `
        <div class="list-row" style="padding:8px 10px">
          <div class="list-row-main">
            <button type="button" class="check-btn" data-toggle-todo="${t.id}" aria-label="Complete">${NB.icon('check')}</button>
            <div class="list-row-info">
              <div class="list-row-title">${NB.esc(t.title)}</div>
              <div class="list-row-meta">
                <span>${NB.esc(t.list || 'General')}</span>
                ${t.dueDate ? `<span>• ${NB.fmtDate(t.dueDate)}</span>` : ''}
              </div>
            </div>
          </div>
          <span class="badge ${t.priority === 'urgent' || t.priority === 'high' ? 'badge-red' : 'badge-neutral'}">${NB.esc(t.priority)}</span>
        </div>
      `).join('') + `</div>`;
      bodyEl.querySelectorAll('[data-toggle-todo]').forEach((btn) => {
        btn.onclick = () => {
          const item = NB.state.todos.find((x) => x.id === btn.dataset.toggleTodo);
          if (item) {
            item.done = !item.done;
            item.status = item.done ? 'done' : 'todo';
            NB.save();
            NB.toast('Task completed', 'success');
          }
        };
      });
      return;
    }

    if (w.type === 'goals') {
      const list = s.goals.slice(0, w.limit || 4);
      if (!list.length) {
        bodyEl.innerHTML = `<div class="chart-empty">${NB.icon('target')}<span>No goals yet.</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="chart-progress-list">` + list.map((g) => {
        const p = NB.getGoalProgress(g);
        const col = g.color || '#4F46E5';
        return `<div class="chart-progress-row">
          <div class="chart-progress-top">
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding-right:8px">${NB.esc(g.title)}</span>
            <span style="color:${col};flex-shrink:0">${p.pct}%</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${p.pct}%;background:${col}"></div></div>
          <span class="text-xs text-muted">${p.doneCount}/${p.totalCount} steps complete</span>
        </div>`;
      }).join('') + `</div>`;
      return;
    }

    if (w.type === 'credits') {
      const pending = s.credits.filter((c) => c.type !== 'taken' && NB.getCreditSummary(c).balance > 0).slice(0, w.limit || 5);
      if (!pending.length) {
        bodyEl.innerHTML = `<div class="chart-empty">${NB.icon('handshake')}<span>No pending credits owed to you.</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="item-list">` + pending.map((c) => {
        const info = NB.getCreditSummary(c);
        return `<div class="list-row" style="padding:8px 10px">
          <div class="list-row-info">
            <div class="list-row-title">${NB.esc(c.person)}</div>
            <div class="list-row-meta">
              <span class="badge ${info.status === 'overdue' ? 'badge-red' : info.status === 'partial' ? 'badge-amber' : 'badge-neutral'}">${info.status}</span>
              ${c.dueDate ? `<span>Due ${NB.fmtDate(c.dueDate)}</span>` : ''}
            </div>
          </div>
          <strong class="text-sm">${NB.fmtMoney(info.balance)}</strong>
        </div>`;
      }).join('') + `</div>`;
      return;
    }

    if (w.type === 'recent_tx') {
      const txs = [...s.transactions].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, w.limit || 6);
      if (!txs.length) {
        bodyEl.innerHTML = `<div class="chart-empty">${NB.icon('wallet')}<span>No transactions recorded yet.</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="item-list">` + txs.map((t) => {
        const cat = NB.getCategory(t.categoryId);
        const col = cat?.color || '#64748B';
        return `<div class="list-row" style="padding:8px 10px">
          <div class="list-row-main">
            <span class="row-icon" style="width:30px;height:30px;background:${col}1f;color:${col}">${NB.icon(t.type === 'income' ? 'arrowDown' : 'arrowUp')}</span>
            <div class="list-row-info">
              <div class="list-row-title">${NB.esc(t.note || cat?.name || 'Transaction')}</div>
              <div class="list-row-meta">${NB.esc(cat?.name || 'Other')} • ${NB.fmtDate(t.date)}</div>
            </div>
          </div>
          <strong class="text-sm ${t.type === 'income' ? 'text-green' : 'text-red'}">${t.type === 'income' ? '+' : '-'}${NB.fmtMoney(t.amount)}</strong>
        </div>`;
      }).join('') + `</div>`;
      return;
    }

    if (w.type === 'hobbies') {
      const list = s.hobbies.slice(0, w.limit || 5);
      if (!list.length) {
        bodyEl.innerHTML = `<div class="chart-empty">${NB.icon('sparkles')}<span>No hobbies added yet.</span></div>`;
        return;
      }
      bodyEl.innerHTML = `<div class="chart-progress-list">` + list.map((h) => {
        const st = NB.getHobbyStats(h);
        const col = h.color || '#4F46E5';
        return `<div class="chart-progress-row">
          <div class="chart-progress-top">
            <span>${NB.esc(h.name)}</span>
            <span style="color:${col}">${st.weekHours}/${h.targetWeeklyHours || 0}h wk</span>
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${st.weekPct}%;background:${col}"></div></div>
        </div>`;
      }).join('') + `</div>`;
      return;
    }

    if (w.type === 'scratchpad') {
      bodyEl.innerHTML = `<textarea class="textarea" id="dash-scratch-${w.id}" style="flex:1;min-height:160px;background:var(--bg);border-color:var(--border)" placeholder="Jot down quick ideas, reminders, or notes...">${NB.esc(s.settings.scratchpad || '')}</textarea>`;
      const ta = bodyEl.querySelector(`#dash-scratch-${w.id}`);
      let timer;
      ta.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          NB.state.settings.scratchpad = ta.value;
          NB.save(true);
        }, 300);
      });
      return;
    }

    if (w.type === 'quick_actions') {
      bodyEl.innerHTML = `<div class="quick-actions-grid">
        <button type="button" class="quick-action-tile" data-qa="tx">${NB.icon('wallet')}<span>Add Transaction</span></button>
        <button type="button" class="quick-action-tile" data-qa="todo">${NB.icon('checkSquare')}<span>New To-Do</span></button>
        <button type="button" class="quick-action-tile" data-qa="goal">${NB.icon('target')}<span>New Goal</span></button>
        <button type="button" class="quick-action-tile" data-qa="credit">${NB.icon('handshake')}<span>Log Credit Given</span></button>
      </div>`;
      bodyEl.querySelectorAll('[data-qa]').forEach((b) => {
        b.onclick = () => {
          const k = b.dataset.qa;
          if (k === 'tx') NB.modules.finance?.openTxModal();
          if (k === 'todo') NB.modules.todos?.openTodoModal();
          if (k === 'goal') NB.modules.goals?.openGoalModal();
          if (k === 'credit') NB.modules.credits?.openCreditModal();
        };
      });
    }
  }

  function openWidgetEditor(widget, isNew = false) {
    const w = JSON.parse(JSON.stringify(widget));
    if (w.type === 'chart' && !w.chart) {
      w.chart = { source: 'expense_by_category', type: 'bar', palette: 'vibrant', showLegend: true, showGrid: true, showLabels: false, smooth: true, donutCutout: 0.58, sort: 'desc' };
    }

    const bodyHTML = `
      <form id="widget-edit-form" class="form-grid">
        <div class="form-field">
          <label class="form-label">Widget Title</label>
          <input class="input" name="title" value="${NB.esc(w.title || '')}" required placeholder="e.g. Monthly Spending" />
        </div>
        <div class="form-field">
          <label class="form-label">Subtitle (optional)</label>
          <input class="input" name="subtitle" value="${NB.esc(w.subtitle || '')}" placeholder="Short caption" />
        </div>

        <div class="form-field">
          <label class="form-label">Width (Desktop Grid)</label>
          <select class="select" name="span">
            <option value="3" ${w.span == 3 ? 'selected' : ''}>Small (1/4 width)</option>
            <option value="4" ${w.span == 4 ? 'selected' : ''}>Medium (1/3 width)</option>
            <option value="6" ${w.span == 6 ? 'selected' : ''}>Half (1/2 width)</option>
            <option value="8" ${w.span == 8 ? 'selected' : ''}>Large (2/3 width)</option>
            <option value="12" ${w.span == 12 ? 'selected' : ''}>Full Width</option>
          </select>
        </div>
        <div class="form-field">
          <label class="form-label">Height</label>
          <select class="select" name="height">
            <option value="compact" ${w.height === 'compact' ? 'selected' : ''}>Compact</option>
            <option value="normal" ${w.height === 'normal' ? 'selected' : ''}>Normal</option>
            <option value="tall" ${w.height === 'tall' ? 'selected' : ''}>Tall</option>
          </select>
        </div>

        ${w.type === 'kpi' ? `
          <div class="form-field full">
            <label class="form-label">Metric to Display</label>
            <select class="select" name="metric">
              ${NB.METRIC_DEFS.map((m) => `<option value="${m.id}" ${w.metric === m.id ? 'selected' : ''}>${NB.esc(m.label)} — ${NB.esc(m.hint)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field full">
            <label class="form-label">Accent Color</label>
            ${NB.colorSwatchesHTML('color', w.color || '#4F46E5')}
          </div>
        ` : ''}

        ${['todos', 'goals', 'credits', 'recent_tx', 'hobbies'].includes(w.type) ? `
          <div class="form-field">
            <label class="form-label">Max Items Shown</label>
            <input class="input" type="number" min="2" max="15" name="limit" value="${w.limit || 5}" />
          </div>
        ` : ''}

        ${w.type === 'chart' ? `
          <div class="form-field full">
            <label class="form-label">Live Chart Preview</label>
            <div id="chart-live-preview" class="card" style="padding:14px;background:var(--bg);min-height:190px"></div>
          </div>
          <div class="form-field full">
            <label class="form-label">Chart Type (14 options)</label>
            <div class="chart-type-strip" id="chart-type-picker">
              ${NB.CHART_TYPES.map((ct) => `<button type="button" class="chart-type-option ${w.chart.type === ct.id ? 'active' : ''}" data-ctype="${ct.id}">${NB.icon(ct.icon)}<span>${NB.esc(ct.label)}</span></button>`).join('')}
            </div>
            <input type="hidden" name="chartType" value="${NB.esc(w.chart.type)}" />
          </div>
          <div class="form-field">
            <label class="form-label">Data Source</label>
            <select class="select" name="chartSource">
              ${NB.CHART_SOURCES.map((ds) => `<option value="${ds.id}" ${w.chart.source === ds.id ? 'selected' : ''}>${NB.esc(ds.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">Color Palette</label>
            <select class="select" name="chartPalette">
              ${Object.entries(NB.CHART_PALETTES).map(([k, p]) => `<option value="${k}" ${w.chart.palette === k ? 'selected' : ''}>${NB.esc(p.label)}</option>`).join('')}
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">Sort Order</label>
            <select class="select" name="chartSort">
              <option value="none" ${w.chart.sort === 'none' ? 'selected' : ''}>Original Order</option>
              <option value="desc" ${w.chart.sort === 'desc' ? 'selected' : ''}>Highest First</option>
              <option value="asc" ${w.chart.sort === 'asc' ? 'selected' : ''}>Lowest First</option>
            </select>
          </div>
          <div class="form-field">
            <label class="form-label">Donut Inner Cutout</label>
            <input type="range" min="0.25" max="0.78" step="0.02" name="donutCutout" value="${w.chart.donutCutout ?? 0.58}" style="margin-top:8px;accent-color:var(--accent)" />
          </div>
          <div class="form-field">
            <label class="checkbox-row"><span>Show Legend</span><label class="switch"><input type="checkbox" name="showLegend" ${w.chart.showLegend !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></label>
          </div>
          <div class="form-field">
            <label class="checkbox-row"><span>Show Gridlines</span><label class="switch"><input type="checkbox" name="showGrid" ${w.chart.showGrid !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></label>
          </div>
          <div class="form-field">
            <label class="checkbox-row"><span>Show Data Labels</span><label class="switch"><input type="checkbox" name="showLabels" ${w.chart.showLabels ? 'checked' : ''} /><span class="switch-slider"></span></label></label>
          </div>
          <div class="form-field">
            <label class="checkbox-row"><span>Smooth Curves</span><label class="switch"><input type="checkbox" name="smooth" ${w.chart.smooth !== false ? 'checked' : ''} /><span class="switch-slider"></span></label></label>
          </div>
        ` : ''}
      </form>
    `;

    NB.openModal({
      title: isNew ? `Add ${w.type === 'chart' ? 'Chart ' : ''}Widget` : 'Customize Widget',
      size: w.type === 'chart' ? 'wide' : '',
      bodyHTML,
      footerHTML: `
        ${!isNew ? `<button type="button" class="btn btn-danger btn-sm" id="we-delete" style="margin-right:auto">${NB.icon('trash')} Remove Widget</button>` : ''}
        <button type="button" class="btn btn-secondary btn-sm" id="we-cancel">Cancel</button>
        <button type="button" class="btn btn-primary btn-sm" id="we-save">${isNew ? 'Add to Dashboard' : 'Save Changes'}</button>
      `,
      onOpen(root) {
        NB.bindSwatches(root);
        const form = root.querySelector('#widget-edit-form');
        const previewHost = root.querySelector('#chart-live-preview');

        const readChartCfg = () => ({
          type: form.chartType?.value || 'bar',
          source: form.chartSource?.value || 'expense_by_category',
          palette: form.chartPalette?.value || 'vibrant',
          sort: form.chartSort?.value || 'none',
          donutCutout: parseFloat(form.donutCutout?.value || '0.58'),
          showLegend: !!form.showLegend?.checked,
          showGrid: !!form.showGrid?.checked,
          showLabels: !!form.showLabels?.checked,
          smooth: !!form.smooth?.checked,
        });

        const refreshPreview = () => {
          if (previewHost) NB.renderChart(previewHost, readChartCfg());
        };

        if (w.type === 'chart') {
          root.querySelectorAll('#chart-type-picker .chart-type-option').forEach((btn) => {
            btn.addEventListener('click', () => {
              root.querySelectorAll('#chart-type-picker .chart-type-option').forEach((b) => b.classList.remove('active'));
              btn.classList.add('active');
              form.chartType.value = btn.dataset.ctype;
              refreshPreview();
            });
          });
          form.querySelectorAll('select, input').forEach((el) => {
            el.addEventListener('change', refreshPreview);
            el.addEventListener('input', refreshPreview);
          });
          refreshPreview();
        }

        root.querySelector('#we-cancel').onclick = NB.closeModal;
        const delBtn = root.querySelector('#we-delete');
        if (delBtn) {
          delBtn.onclick = () => {
            NB.confirmDelete(w.title || 'this widget', () => {
              NB.state.widgets = NB.state.widgets.filter((x) => x.id !== w.id);
              NB.save();
              NB.toast('Widget removed', 'info');
            });
          };
        }

        root.querySelector('#we-save').onclick = () => {
          const updated = {
            ...w,
            title: form.title.value.trim() || w.title || 'Widget',
            subtitle: form.subtitle.value.trim(),
            span: Number(form.span.value) || 4,
            height: form.height.value || 'normal',
          };
          if (w.type === 'kpi') {
            updated.metric = form.metric.value;
            updated.color = form.color.value;
          }
          if (form.limit) updated.limit = Math.max(2, Math.min(15, Number(form.limit.value) || 5));
          if (w.type === 'chart') updated.chart = readChartCfg();

          if (isNew) {
            NB.state.widgets.push(updated);
            NB.toast('Widget added to dashboard', 'success');
          } else {
            const idx = NB.state.widgets.findIndex((x) => x.id === w.id);
            if (idx >= 0) NB.state.widgets[idx] = updated;
            NB.toast('Widget updated', 'success');
          }
          NB.closeModal();
          NB.save();
        };
      },
    });
  }

  function openAddWidgetLibrary() {
    NB.openModal({
      title: 'Add Dashboard Widget',
      size: 'wide',
      bodyHTML: `<p class="text-sm text-muted mb-12">Choose a widget to add to your dashboard. You can resize, reorder, edit, or delete it anytime.</p>
        <div class="library-grid">
          ${WIDGET_LIBRARY.map((item) => `
            <button type="button" class="library-item" data-add-type="${item.type}">
              <span class="stat-icon" style="background:var(--accent-soft);color:var(--accent)">${NB.icon(item.icon)}</span>
              <strong>${NB.esc(item.title)}</strong>
              <span>${NB.esc(item.desc)}</span>
            </button>
          `).join('')}
        </div>`,
      onOpen(root) {
        root.querySelectorAll('[data-add-type]').forEach((btn) => {
          btn.onclick = () => {
            const t = btn.dataset.addType;
            const defaults = {
              id: NB.uid('w'),
              type: t,
              title: WIDGET_LIBRARY.find((x) => x.type === t)?.title || 'Widget',
              subtitle: '',
              span: t === 'kpi' ? 3 : t === 'chart' ? 6 : 4,
              height: t === 'kpi' || t === 'quick_actions' ? 'compact' : 'normal',
              metric: 'net_balance',
              color: '#4F46E5',
              limit: 5,
            };
            if (t === 'chart') {
              defaults.title = 'New Custom Chart';
              defaults.chart = { source: 'expense_by_category', type: 'donut', palette: 'vibrant', showLegend: true, showGrid: true, showLabels: true, smooth: true, donutCutout: 0.58, sort: 'desc' };
            }
            openWidgetEditor(defaults, true);
          };
        });
      },
    });
  }

  NB.modules = NB.modules || {};
  NB.modules.dashboard = {
    title: 'Dashboard',
    subtitle: '',
    getContextActions() {
      return `
        <button type="button" class="btn btn-secondary btn-sm ${editMode ? 'btn-active' : ''}" id="dash-customize-btn">
          ${NB.icon('sliders')}<span class="btn-label">${editMode ? 'Done' : 'Customize'}</span>
        </button>
      `;
    },
    bindContextActions() {
      const btn = document.getElementById('dash-customize-btn');
      if (btn) btn.onclick = () => {
        editMode = !editMode;
        NB.app.renderCurrent();
      };
    },
    quickAdd: openAddWidgetLibrary,
    render(container) {
      const widgets = NB.state.widgets || [];

      container.innerHTML = `
        <div class="dashboard-banner">
          <div class="dashboard-presets">
            ${PRESETS.map((p) => `<button type="button" class="preset-chip ${NB.state.activePreset === p.id ? 'active' : ''}" data-preset="${p.id}">${NB.esc(p.label)}</button>`).join('')}
          </div>
          <div class="toolbar-group">
            <button type="button" class="btn btn-secondary btn-sm" id="dash-add-widget">${NB.icon('plus')} Add Widget</button>
            <button type="button" class="btn ${editMode ? 'btn-primary' : 'btn-secondary'} btn-sm" id="dash-toggle-edit">${NB.icon('sliders')} ${editMode ? 'Finish Editing' : 'Edit Layout'}</button>
          </div>
        </div>

        ${editMode ? `
          <div class="edit-mode-bar">
            <span class="text-sm"><strong>Customize Mode:</strong> Drag cards to reorder (or use arrow buttons on iPhone), resize widths, customize charts, or delete widgets.</span>
            <button type="button" class="btn btn-secondary btn-xs" id="dash-reset-layout">${NB.icon('refresh')} Reset Default</button>
          </div>
        ` : ''}

        <div class="dashboard-grid" id="dashboard-grid"></div>
      `;

      container.querySelector('#dash-add-widget').onclick = openAddWidgetLibrary;
      container.querySelector('#dash-toggle-edit').onclick = () => {
        editMode = !editMode;
        NB.app.renderCurrent();
      };
      container.querySelector('#dash-reset-layout')?.addEventListener('click', () => {
        NB.state.activePreset = 'overview';
        NB.state.widgets = NB.createPresetWidgets('overview');
        NB.save();
        NB.toast('Dashboard reset to default overview', 'info');
      });
      container.querySelectorAll('[data-preset]').forEach((chip) => {
        chip.onclick = () => {
          const id = chip.dataset.preset;
          NB.state.activePreset = id;
          NB.state.widgets = NB.createPresetWidgets(id);
          NB.save();
          NB.toast(`Switched to ${chip.textContent} layout`, 'success');
        };
      });

      const grid = container.querySelector('#dashboard-grid');
      if (!widgets.length) {
        grid.innerHTML = `<div style="grid-column:1/-1">${NB.emptyStateHTML('dashboard', 'Your dashboard is empty', 'Add customizable KPI cards, charts (14 types!), to-do lists, or quick notes.', `<button class="btn btn-primary btn-sm" id="empty-add-w">${NB.icon('plus')} Add First Widget</button>`)}</div>`;
        grid.querySelector('#empty-add-w').onclick = openAddWidgetLibrary;
        return;
      }

      widgets.forEach((w, idx) => {
        const card = document.createElement('section');
        card.className = `widget span-${w.span || 4} h-${w.height || 'normal'} ${editMode ? 'widget-editing' : ''}`;
        card.dataset.wid = w.id;
        card.draggable = editMode;

        const showHeader = w.type !== 'kpi' || editMode;
        card.innerHTML = `
          ${showHeader ? `
            <div class="widget-header">
              <div class="widget-title-wrap">
                <div class="widget-title">${NB.esc(w.title || 'Widget')}</div>
                ${w.subtitle ? `<div class="widget-sub">${NB.esc(w.subtitle)}</div>` : ''}
              </div>
              <div class="widget-controls">
                ${w.type === 'chart' ? `<button type="button" class="icon-btn" data-act="edit" title="Customize chart type & style">${NB.icon('sliders')}</button>` : ''}
                ${w.type !== 'chart' ? `<button type="button" class="icon-btn" data-act="edit" title="Edit widget">${NB.icon('edit')}</button>` : ''}
                ${editMode ? `
                  <button type="button" class="icon-btn" data-act="dup" title="Duplicate">${NB.icon('copy')}</button>
                  <button type="button" class="icon-btn danger" data-act="del" title="Remove">${NB.icon('trash')}</button>
                ` : ''}
              </div>
            </div>
          ` : ''}
          <div class="widget-body" id="wb-${w.id}"></div>
          ${editMode ? `
            <div class="widget-edit-footer">
              <div class="size-pills">
                ${[{ s: 3, l: 'S' }, { s: 4, l: 'M' }, { s: 6, l: 'L' }, { s: 8, l: 'XL' }, { s: 12, l: 'Full' }].map((o) =>
                  `<button type="button" class="size-pill ${w.span == o.s ? 'active' : ''}" data-span="${o.s}">${o.l}</button>`
                ).join('')}
              </div>
              <div class="flex gap-6">
                <button type="button" class="icon-btn" data-move="-1" ${idx === 0 ? 'disabled style="opacity:0.3"' : ''} title="Move earlier" style="width:26px;height:26px">${NB.icon('arrowLeft')}</button>
                <button type="button" class="icon-btn" data-move="1" ${idx === widgets.length - 1 ? 'disabled style="opacity:0.3"' : ''} title="Move later" style="width:26px;height:26px">${NB.icon('arrowRight')}</button>
              </div>
            </div>
          ` : ''}
        `;

        renderWidgetContent(w, card.querySelector(`#wb-${w.id}`));

        card.querySelectorAll('[data-act="edit"]').forEach((b) => b.onclick = () => openWidgetEditor(w));
        card.querySelectorAll('[data-act="dup"]').forEach((b) => b.onclick = () => {
          const copy = JSON.parse(JSON.stringify(w));
          copy.id = NB.uid('w');
          copy.title = (copy.title || 'Widget') + ' (Copy)';
          NB.state.widgets.splice(idx + 1, 0, copy);
          NB.save();
          NB.toast('Widget duplicated', 'success');
        });
        card.querySelectorAll('[data-act="del"]').forEach((b) => b.onclick = () => {
          NB.confirmDelete(w.title || 'this widget', () => {
            NB.state.widgets = NB.state.widgets.filter((x) => x.id !== w.id);
            NB.save();
            NB.toast('Widget deleted', 'info');
          });
        });
        card.querySelectorAll('[data-span]').forEach((b) => b.onclick = () => {
          w.span = Number(b.dataset.span);
          NB.save();
        });
        card.querySelectorAll('[data-move]').forEach((b) => b.onclick = () => {
          const delta = Number(b.dataset.move);
          const to = idx + delta;
          if (to < 0 || to >= widgets.length) return;
          const [moved] = NB.state.widgets.splice(idx, 1);
          NB.state.widgets.splice(to, 0, moved);
          NB.save();
        });

        // Drag & drop reorder in edit mode
        if (editMode) {
          card.addEventListener('dragstart', () => { dragId = w.id; card.classList.add('dragging'); });
          card.addEventListener('dragend', () => { dragId = null; card.classList.remove('dragging'); grid.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over')); });
          card.addEventListener('dragover', (e) => { e.preventDefault(); if (dragId && dragId !== w.id) card.classList.add('drag-over'); });
          card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
          card.addEventListener('drop', (e) => {
            e.preventDefault();
            card.classList.remove('drag-over');
            if (!dragId || dragId === w.id) return;
            const fromIdx = NB.state.widgets.findIndex((x) => x.id === dragId);
            const toIdx = NB.state.widgets.findIndex((x) => x.id === w.id);
            if (fromIdx < 0 || toIdx < 0) return;
            const [item] = NB.state.widgets.splice(fromIdx, 1);
            NB.state.widgets.splice(toIdx, 0, item);
            NB.save();
          });
        }

        grid.appendChild(card);
      });
    },
  };
})();
