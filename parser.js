/**
 * YXMD XML Parser
 * Parses Alteryx workflow XML into a structured graph of nodes and connections.
 */
const YxmdParser = (() => {

  function parse(xmlString) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlString, 'text/xml');

    const parseError = doc.querySelector('parsererror');
    if (parseError) {
      throw new Error('Invalid XML: ' + parseError.textContent.slice(0, 200));
    }

    const root = doc.documentElement;
    const version = root.getAttribute('yxmdVer') || 'unknown';

    const nodes = parseNodes(root);
    const connections = parseConnections(root);
    const properties = parseProperties(root);

    return { version, nodes, connections, properties };
  }

  function parseNodes(root) {
    const nodes = [];
    const nodeEls = root.querySelectorAll('Nodes > Node');

    nodeEls.forEach(nodeEl => {
      const id = nodeEl.getAttribute('ToolID');
      const guiSettings = nodeEl.querySelector('GuiSettings');
      const engineDll = nodeEl.querySelector('EngineSettings')
        ? nodeEl.querySelector('EngineSettings').getAttribute('EngineDll') || ''
        : '';

      let plugin = guiSettings ? guiSettings.getAttribute('Plugin') || '' : '';
      let toolType = classifyTool(plugin, engineDll);

      // Position
      const posEl = guiSettings ? guiSettings.querySelector('Position') : null;
      const x = posEl ? parseFloat(posEl.getAttribute('x')) || 0 : 0;
      const y = posEl ? parseFloat(posEl.getAttribute('y')) || 0 : 0;

      // Annotation
      const annotEl = nodeEl.querySelector('Properties > Annotation');
      let annotation = '';
      if (annotEl) {
        const nameEl = annotEl.querySelector('Name');
        const defaultEl = annotEl.querySelector('DefaultAnnotationText');
        annotation = (nameEl && nameEl.textContent.trim())
          || (defaultEl && defaultEl.textContent.trim())
          || '';
      }

      // Configuration summary
      const configEl = nodeEl.querySelector('Properties > Configuration');
      const config = configEl ? summarizeConfig(configEl) : {};

      // Macro path
      const macroEl = nodeEl.querySelector('Properties > MacroCustomFullPath');
      const macro = macroEl ? macroEl.textContent.trim() : '';

      nodes.push({
        id,
        plugin,
        toolType,
        x,
        y,
        annotation,
        config,
        macro,
        engineDll,
        rawXml: nodeEl.outerHTML
      });
    });

    return nodes;
  }

  function parseConnections(root) {
    const connections = [];
    const connEls = root.querySelectorAll('Connections > Connection');

    connEls.forEach(connEl => {
      const origin = connEl.querySelector('Origin');
      const dest = connEl.querySelector('Destination');
      if (!origin || !dest) return;

      connections.push({
        sourceId: origin.getAttribute('ToolID'),
        sourceAnchor: origin.getAttribute('Connection') || 'Output',
        targetId: dest.getAttribute('ToolID'),
        targetAnchor: dest.getAttribute('Connection') || 'Input'
      });
    });

    return connections;
  }

  function parseProperties(root) {
    const props = {};
    const metaEl = root.querySelector('Properties > MetaInfo');
    if (metaEl) {
      for (const child of metaEl.children) {
        props[child.tagName] = child.textContent.trim();
      }
    }
    return props;
  }

  function classifyTool(plugin, engineDll) {
    const p = (plugin + ' ' + engineDll).toLowerCase();
    if (p.includes('dbfileinput') || p.includes('input')) return 'input';
    if (p.includes('dbfileoutput') || p.includes('output') || p.includes('render')) return 'output';
    if (p.includes('browse')) return 'browse';
    if (p.includes('filter') || p.includes('select')) return 'filter';
    if (p.includes('sort')) return 'sort';
    if (p.includes('join') || p.includes('union') || p.includes('append')) return 'join';
    if (p.includes('formula') || p.includes('multirow') || p.includes('generate')) return 'formula';
    if (p.includes('macro') || p.includes('.yxmc')) return 'macro';
    if (p.includes('summarize') || p.includes('crosstab') || p.includes('aggregate')) return 'aggregate';
    if (p.includes('sample') || p.includes('random')) return 'sample';
    if (p.includes('unique') || p.includes('distinct')) return 'unique';
    if (p.includes('comment') || p.includes('text')) return 'comment';
    if (p.includes('spatial') || p.includes('map')) return 'spatial';
    return 'transform';
  }

  function summarizeConfig(configEl) {
    const summary = {};
    const walk = (el, prefix) => {
      if (el.children.length === 0) {
        const key = prefix || el.tagName;
        const val = el.textContent.trim();
        if (val) summary[key] = val.length > 200 ? val.slice(0, 200) + '...' : val;
      } else {
        for (const child of el.children) {
          const newPrefix = prefix ? prefix + '.' + child.tagName : child.tagName;
          walk(child, newPrefix);
        }
      }
    };
    // Collect attributes too
    for (const attr of configEl.attributes) {
      summary['@' + attr.name] = attr.value;
    }
    walk(configEl, '');
    return summary;
  }

  return { parse };
})();
