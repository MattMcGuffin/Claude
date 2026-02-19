/**
 * Workflow Renderer
 * Renders parsed YXMD workflow as interactive nodes and connections on a canvas.
 */
const Renderer = (() => {

  const NODE_W = 160;
  const NODE_H = 60;
  const PADDING = 40;

  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let isPanning = false;
  let panStartX = 0;
  let panStartY = 0;

  let nodesContainer;
  let svgEl;
  let canvasContainer;
  let workflow = null;
  let selectedNodeId = null;
  let onNodeSelect = null;

  const TOOL_ICONS = {
    input:     '{ }',
    output:    '[ ]',
    browse:    '\u25A3',
    filter:    '\u25C7',
    sort:      '\u2195',
    join:      '\u2A1D',
    formula:   'fx',
    macro:     '\u2699',
    aggregate: '\u03A3',
    sample:    '%',
    unique:    '!',
    comment:   '#',
    spatial:   '\u2316',
    transform: '\u21C4'
  };

  const TOOL_COLORS = {
    input:     '#3b82f6',
    output:    '#10b981',
    browse:    '#8b5cf6',
    filter:    '#f59e0b',
    sort:      '#06b6d4',
    join:      '#ec4899',
    formula:   '#f97316',
    macro:     '#6366f1',
    aggregate: '#14b8a6',
    sample:    '#a855f7',
    unique:    '#84cc16',
    comment:   '#9ca3af',
    spatial:   '#0ea5e9',
    transform: '#64748b'
  };

  function init(container, svg, nodesDiv, selectCallback) {
    canvasContainer = container;
    svgEl = svg;
    nodesContainer = nodesDiv;
    onNodeSelect = selectCallback;
    setupPanZoom();
  }

  function render(wf) {
    workflow = wf;
    nodesContainer.innerHTML = '';
    selectedNodeId = null;

    // Auto-layout if positions are all zero
    const allZero = wf.nodes.every(n => n.x === 0 && n.y === 0);
    if (allZero) {
      autoLayout(wf);
    }

    // Render nodes
    wf.nodes.forEach(node => {
      const el = createNodeElement(node);
      nodesContainer.appendChild(el);
    });

    drawConnections();
    fitToView();
  }

  function createNodeElement(node) {
    const el = document.createElement('div');
    el.className = 'node';
    el.dataset.id = node.id;
    el.style.left = node.x + 'px';
    el.style.top = node.y + 'px';
    el.style.width = NODE_W + 'px';

    const color = TOOL_COLORS[node.toolType] || TOOL_COLORS.transform;
    el.style.borderColor = color;

    const icon = TOOL_ICONS[node.toolType] || '\u21C4';
    const label = node.annotation || shortPluginName(node.plugin) || 'Tool ' + node.id;

    el.innerHTML = `
      <div class="node-icon" style="background:${color}">${icon}</div>
      <div class="node-body">
        <div class="node-label" title="${escHtml(label)}">${escHtml(label)}</div>
        <div class="node-type">${escHtml(node.toolType)} #${node.id}</div>
      </div>
    `;

    // Input/output anchors
    const inputAnchor = document.createElement('div');
    inputAnchor.className = 'anchor anchor-in';
    el.appendChild(inputAnchor);

    const outputAnchor = document.createElement('div');
    outputAnchor.className = 'anchor anchor-out';
    el.appendChild(outputAnchor);

    el.addEventListener('click', (e) => {
      e.stopPropagation();
      selectNode(node.id);
    });

    return el;
  }

  function selectNode(id) {
    // Deselect previous
    const prev = nodesContainer.querySelector('.node.selected');
    if (prev) prev.classList.remove('selected');

    if (selectedNodeId === id) {
      selectedNodeId = null;
      if (onNodeSelect) onNodeSelect(null);
      return;
    }

    selectedNodeId = id;
    const el = nodesContainer.querySelector(`.node[data-id="${id}"]`);
    if (el) el.classList.add('selected');

    const node = workflow.nodes.find(n => n.id === id);
    if (onNodeSelect) onNodeSelect(node);
  }

  function drawConnections() {
    svgEl.innerHTML = '';

    if (!workflow) return;

    const nodeMap = {};
    workflow.nodes.forEach(n => {
      nodeMap[n.id] = n;
    });

    workflow.connections.forEach(conn => {
      const src = nodeMap[conn.sourceId];
      const tgt = nodeMap[conn.targetId];
      if (!src || !tgt) return;

      const x1 = src.x + NODE_W;
      const y1 = src.y + NODE_H / 2;
      const x2 = tgt.x;
      const y2 = tgt.y + NODE_H / 2;

      const dx = Math.abs(x2 - x1) * 0.5;

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}`);
      path.setAttribute('class', 'connection');
      path.setAttribute('data-source', conn.sourceId);
      path.setAttribute('data-target', conn.targetId);

      // Arrow
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      const ax = x2 - 6;
      arrow.setAttribute('points', `${x2},${y2} ${ax},${y2 - 4} ${ax},${y2 + 4}`);
      arrow.setAttribute('class', 'connection-arrow');

      svgEl.appendChild(path);
      svgEl.appendChild(arrow);
    });

    // Update SVG viewBox to match content
    updateSvgSize();
  }

  function updateSvgSize() {
    if (!workflow || workflow.nodes.length === 0) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    workflow.nodes.forEach(n => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    });

    const w = maxX - minX + PADDING * 2;
    const h = maxY - minY + PADDING * 2;

    svgEl.style.width = w + 'px';
    svgEl.style.height = h + 'px';
    nodesContainer.style.width = w + 'px';
    nodesContainer.style.height = h + 'px';
  }

  function autoLayout(wf) {
    // Simple left-to-right topological layout
    const adjacency = {};
    const inDegree = {};

    wf.nodes.forEach(n => {
      adjacency[n.id] = [];
      inDegree[n.id] = 0;
    });

    wf.connections.forEach(c => {
      if (adjacency[c.sourceId]) {
        adjacency[c.sourceId].push(c.targetId);
      }
      if (inDegree[c.targetId] !== undefined) {
        inDegree[c.targetId]++;
      }
    });

    // BFS topological sort
    const queue = [];
    const levels = {};

    Object.keys(inDegree).forEach(id => {
      if (inDegree[id] === 0) {
        queue.push(id);
        levels[id] = 0;
      }
    });

    while (queue.length > 0) {
      const id = queue.shift();
      const neighbors = adjacency[id] || [];
      neighbors.forEach(nid => {
        inDegree[nid]--;
        levels[nid] = Math.max(levels[nid] || 0, (levels[id] || 0) + 1);
        if (inDegree[nid] === 0) {
          queue.push(nid);
        }
      });
    }

    // Assign any unvisited nodes
    wf.nodes.forEach(n => {
      if (levels[n.id] === undefined) levels[n.id] = 0;
    });

    // Group by level
    const groups = {};
    wf.nodes.forEach(n => {
      const lvl = levels[n.id];
      if (!groups[lvl]) groups[lvl] = [];
      groups[lvl].push(n);
    });

    const gapX = NODE_W + 80;
    const gapY = NODE_H + 40;

    Object.keys(groups).forEach(lvl => {
      const col = parseInt(lvl);
      groups[lvl].forEach((node, row) => {
        node.x = PADDING + col * gapX;
        node.y = PADDING + row * gapY;
      });
    });
  }

  function fitToView() {
    if (!workflow || workflow.nodes.length === 0) return;

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    workflow.nodes.forEach(n => {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + NODE_W);
      maxY = Math.max(maxY, n.y + NODE_H);
    });

    const contentW = maxX - minX + PADDING * 2;
    const contentH = maxY - minY + PADDING * 2;
    const containerW = canvasContainer.clientWidth;
    const containerH = canvasContainer.clientHeight;

    scale = Math.min(containerW / contentW, containerH / contentH, 1.5);
    offsetX = (containerW - contentW * scale) / 2 - minX * scale + PADDING * scale;
    offsetY = (containerH - contentH * scale) / 2 - minY * scale + PADDING * scale;

    applyTransform();
  }

  function applyTransform() {
    const inner = canvasContainer.querySelector('#connections-svg');
    const nodes = canvasContainer.querySelector('#nodes-container');
    const t = `translate(${offsetX}px, ${offsetY}px) scale(${scale})`;
    inner.style.transform = t;
    nodes.style.transform = t;
  }

  function setupPanZoom() {
    canvasContainer.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.9 : 1.1;
      const rect = canvasContainer.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      offsetX = mx - (mx - offsetX) * delta;
      offsetY = my - (my - offsetY) * delta;
      scale *= delta;
      scale = Math.max(0.1, Math.min(3, scale));

      applyTransform();
    }, { passive: false });

    canvasContainer.addEventListener('mousedown', (e) => {
      if (e.target === canvasContainer || e.target === svgEl) {
        isPanning = true;
        panStartX = e.clientX - offsetX;
        panStartY = e.clientY - offsetY;
        canvasContainer.style.cursor = 'grabbing';
      }
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanning) return;
      offsetX = e.clientX - panStartX;
      offsetY = e.clientY - panStartY;
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      isPanning = false;
      if (canvasContainer) canvasContainer.style.cursor = 'grab';
    });

    // Click on canvas to deselect
    canvasContainer.addEventListener('click', (e) => {
      if (e.target === canvasContainer || e.target === svgEl || e.target === nodesContainer) {
        selectNode(selectedNodeId);
      }
    });
  }

  function zoomIn() {
    scale = Math.min(scale * 1.2, 3);
    applyTransform();
  }

  function zoomOut() {
    scale = Math.max(scale / 1.2, 0.1);
    applyTransform();
  }

  function shortPluginName(plugin) {
    if (!plugin) return '';
    const parts = plugin.split('.');
    return parts[parts.length - 1] || plugin;
  }

  function escHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  return { init, render, fitToView, zoomIn, zoomOut };
})();
