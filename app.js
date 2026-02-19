/**
 * YXMD Viewer - Main Application
 */
(function () {
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const workspace = document.getElementById('workspace');
  const detailPanel = document.getElementById('detail-panel');
  const panelTitle = document.getElementById('panel-title');
  const panelContent = document.getElementById('panel-content');
  const statusText = document.getElementById('status-text');
  const nodeCount = document.getElementById('node-count');

  // Initialize renderer
  Renderer.init(
    document.getElementById('canvas-container'),
    document.getElementById('connections-svg'),
    document.getElementById('nodes-container'),
    showNodeDetails
  );

  // --- File handling ---
  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });

  dropZone.addEventListener('dragleave', () => {
    dropZone.classList.remove('drag-over');
  });

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (file) loadFile(file);
  });

  function loadFile(file) {
    statusText.textContent = 'Loading ' + file.name + '...';
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        processXml(e.target.result, file.name);
      } catch (err) {
        statusText.textContent = 'Error: ' + err.message;
        console.error(err);
      }
    };
    reader.onerror = () => {
      statusText.textContent = 'Failed to read file.';
    };
    reader.readAsText(file);
  }

  function processXml(xmlString, fileName) {
    const wf = YxmdParser.parse(xmlString);

    dropZone.classList.add('hidden');
    workspace.classList.remove('hidden');
    detailPanel.classList.add('hidden');

    Renderer.render(wf);

    statusText.textContent = fileName + ' (v' + wf.version + ')';
    nodeCount.textContent = wf.nodes.length + ' tools, ' + wf.connections.length + ' connections';

    // Store for detail panel
    window.__currentWorkflow = wf;
  }

  // --- Detail panel ---
  function showNodeDetails(node) {
    if (!node) {
      detailPanel.classList.add('hidden');
      return;
    }

    detailPanel.classList.remove('hidden');
    panelTitle.textContent = node.annotation || shortPlugin(node.plugin) || 'Tool #' + node.id;

    let html = '';
    html += `<div class="detail-section">
      <h3>General</h3>
      <table>
        <tr><td>ID</td><td>${node.id}</td></tr>
        <tr><td>Type</td><td><span class="badge badge-${node.toolType}">${node.toolType}</span></td></tr>
        <tr><td>Plugin</td><td>${esc(node.plugin || 'N/A')}</td></tr>
        <tr><td>Position</td><td>(${node.x}, ${node.y})</td></tr>
      </table>
    </div>`;

    if (node.macro) {
      html += `<div class="detail-section">
        <h3>Macro</h3>
        <code>${esc(node.macro)}</code>
      </div>`;
    }

    if (node.annotation) {
      html += `<div class="detail-section">
        <h3>Annotation</h3>
        <p>${esc(node.annotation)}</p>
      </div>`;
    }

    // Configuration
    const configKeys = Object.keys(node.config);
    if (configKeys.length > 0) {
      html += `<div class="detail-section">
        <h3>Configuration</h3>
        <table>`;
      configKeys.forEach(key => {
        html += `<tr><td>${esc(key)}</td><td>${esc(node.config[key])}</td></tr>`;
      });
      html += `</table></div>`;
    }

    // Connections
    const wf = window.__currentWorkflow;
    if (wf) {
      const incoming = wf.connections.filter(c => c.targetId === node.id);
      const outgoing = wf.connections.filter(c => c.sourceId === node.id);

      if (incoming.length > 0 || outgoing.length > 0) {
        html += `<div class="detail-section"><h3>Connections</h3>`;
        if (incoming.length > 0) {
          html += '<p class="conn-label">Inputs:</p><ul>';
          incoming.forEach(c => {
            const src = wf.nodes.find(n => n.id === c.sourceId);
            const name = src ? (src.annotation || shortPlugin(src.plugin) || 'Tool #' + src.id) : '#' + c.sourceId;
            html += `<li>${esc(name)} (${esc(c.sourceAnchor)})</li>`;
          });
          html += '</ul>';
        }
        if (outgoing.length > 0) {
          html += '<p class="conn-label">Outputs:</p><ul>';
          outgoing.forEach(c => {
            const tgt = wf.nodes.find(n => n.id === c.targetId);
            const name = tgt ? (tgt.annotation || shortPlugin(tgt.plugin) || 'Tool #' + tgt.id) : '#' + c.targetId;
            html += `<li>${esc(name)} (${esc(c.targetAnchor)})</li>`;
          });
          html += '</ul>';
        }
        html += '</div>';
      }
    }

    // Raw XML toggle
    html += `<div class="detail-section">
      <h3 class="collapsible" onclick="this.classList.toggle('open');this.nextElementSibling.classList.toggle('hidden')">
        Raw XML <span class="toggle-icon">&#9654;</span>
      </h3>
      <pre class="raw-xml hidden">${esc(formatXml(node.rawXml))}</pre>
    </div>`;

    panelContent.innerHTML = html;
  }

  document.getElementById('btn-close-panel').addEventListener('click', () => {
    detailPanel.classList.add('hidden');
  });

  // --- Header buttons ---
  document.getElementById('btn-zoom-in').addEventListener('click', () => Renderer.zoomIn());
  document.getElementById('btn-zoom-out').addEventListener('click', () => Renderer.zoomOut());
  document.getElementById('btn-fit').addEventListener('click', () => Renderer.fitToView());
  document.getElementById('btn-sample').addEventListener('click', loadSample);

  // --- Sample workflow ---
  function loadSample() {
    const xml = `<?xml version="1.0"?>
<AlteryxDocument yxmdVer="2024.1">
  <Nodes>
    <Node ToolID="1">
      <GuiSettings Plugin="AlteryxBasePluginsGui.DbFileInput.DbFileInput">
        <Position x="54" y="54" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <Passwords />
          <File OutputFileName="" FileFormat="19" SearchSubDirs="False" RecordLimit="">customers.csv</File>
        </Configuration>
        <Annotation>
          <Name>Input: customers.csv</Name>
          <DefaultAnnotationText>customers.csv</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxDbFileInput" />
    </Node>
    <Node ToolID="2">
      <GuiSettings Plugin="AlteryxBasePluginsGui.Filter.Filter">
        <Position x="294" y="54" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <Expression>[Status] = "Active"</Expression>
          <Mode>Simple</Mode>
        </Configuration>
        <Annotation>
          <Name>Filter Active</Name>
          <DefaultAnnotationText>[Status] = "Active"</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxFilter" />
    </Node>
    <Node ToolID="3">
      <GuiSettings Plugin="AlteryxBasePluginsGui.Formula.Formula">
        <Position x="534" y="54" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <FormulaFields>
            <FormulaField Expression="[FirstName] + ' ' + [LastName]" Field="FullName" Type="V_String" Size="100" />
            <FormulaField Expression="DateTimeDiff([JoinDate], DateTimeNow(), 'days')" Field="DaysSinceJoin" Type="Int32" Size="4" />
          </FormulaFields>
        </Configuration>
        <Annotation>
          <Name>Calculate Fields</Name>
          <DefaultAnnotationText>FullName, DaysSinceJoin</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxFormula" />
    </Node>
    <Node ToolID="4">
      <GuiSettings Plugin="AlteryxBasePluginsGui.Sort.Sort">
        <Position x="774" y="54" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <SortInfo locale="0">
            <Field field="DaysSinceJoin" order="Descending" />
          </SortInfo>
        </Configuration>
        <Annotation>
          <Name>Sort by Tenure</Name>
          <DefaultAnnotationText>DaysSinceJoin - Descending</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxSort" />
    </Node>
    <Node ToolID="5">
      <GuiSettings Plugin="AlteryxBasePluginsGui.DbFileInput.DbFileInput">
        <Position x="54" y="198" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <File OutputFileName="" FileFormat="19" SearchSubDirs="False" RecordLimit="">orders.csv</File>
        </Configuration>
        <Annotation>
          <Name>Input: orders.csv</Name>
          <DefaultAnnotationText>orders.csv</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxDbFileInput" />
    </Node>
    <Node ToolID="6">
      <GuiSettings Plugin="AlteryxBasePluginsGui.AlteryxSummarize.AlteryxSummarize">
        <Position x="294" y="198" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <SummarizeFields>
            <SummarizeField field="CustomerID" action="GroupBy" />
            <SummarizeField field="OrderTotal" action="Sum" rename="TotalSpent" />
            <SummarizeField field="OrderID" action="Count" rename="OrderCount" />
          </SummarizeFields>
        </Configuration>
        <Annotation>
          <Name>Summarize Orders</Name>
          <DefaultAnnotationText>GroupBy: CustomerID; Sum: OrderTotal; Count: OrderID</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxSummarize" />
    </Node>
    <Node ToolID="7">
      <GuiSettings Plugin="AlteryxBasePluginsGui.Join.Join">
        <Position x="774" y="198" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <JoinByRecordPos>False</JoinByRecordPos>
          <JoinFields>
            <JoinField RightField="CustomerID" LeftField="CustomerID" />
          </JoinFields>
        </Configuration>
        <Annotation>
          <Name>Join Customer + Orders</Name>
          <DefaultAnnotationText>Join on CustomerID</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxJoin" />
    </Node>
    <Node ToolID="8">
      <GuiSettings Plugin="AlteryxBasePluginsGui.DbFileOutput.DbFileOutput">
        <Position x="1014" y="198" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <File FileFormat="19" MaxRecords="">customer_report.csv</File>
        </Configuration>
        <Annotation>
          <Name>Output: customer_report.csv</Name>
          <DefaultAnnotationText>customer_report.csv</DefaultAnnotationText>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxDbFileOutput" />
    </Node>
    <Node ToolID="9">
      <GuiSettings Plugin="AlteryxBasePluginsGui.Browse.Browse">
        <Position x="1014" y="54" />
      </GuiSettings>
      <Properties>
        <Configuration>
          <TempFile>C:\\temp\\browse.yxdb</TempFile>
        </Configuration>
        <Annotation>
          <Name>Browse Results</Name>
        </Annotation>
      </Properties>
      <EngineSettings EngineDll="AlteryxBasePluginsEngine.dll" EngineDllEntryPoint="AlteryxBrowse" />
    </Node>
  </Nodes>
  <Connections>
    <Connection>
      <Origin ToolID="1" Connection="Output" />
      <Destination ToolID="2" Connection="Input" />
    </Connection>
    <Connection>
      <Origin ToolID="2" Connection="True" />
      <Destination ToolID="3" Connection="Input" />
    </Connection>
    <Connection>
      <Origin ToolID="3" Connection="Output" />
      <Destination ToolID="4" Connection="Input" />
    </Connection>
    <Connection>
      <Origin ToolID="4" Connection="Output" />
      <Destination ToolID="7" Connection="Left" />
    </Connection>
    <Connection>
      <Origin ToolID="5" Connection="Output" />
      <Destination ToolID="6" Connection="Input" />
    </Connection>
    <Connection>
      <Origin ToolID="6" Connection="Output" />
      <Destination ToolID="7" Connection="Right" />
    </Connection>
    <Connection>
      <Origin ToolID="7" Connection="Join" />
      <Destination ToolID="8" Connection="Input" />
    </Connection>
    <Connection>
      <Origin ToolID="7" Connection="Join" />
      <Destination ToolID="9" Connection="Input" />
    </Connection>
  </Connections>
  <Properties>
    <MetaInfo>
      <Name>Customer Report Workflow</Name>
      <Description>Joins customer data with order summaries to create a report</Description>
      <Author>Sample</Author>
    </MetaInfo>
  </Properties>
</AlteryxDocument>`;

    try {
      processXml(xml, 'sample-workflow.yxmd');
    } catch (err) {
      statusText.textContent = 'Error loading sample: ' + err.message;
    }
  }

  // --- Utilities ---
  function shortPlugin(plugin) {
    if (!plugin) return '';
    const parts = plugin.split('.');
    return parts[parts.length - 1] || plugin;
  }

  function esc(str) {
    const el = document.createElement('span');
    el.textContent = str || '';
    return el.innerHTML;
  }

  function formatXml(xml) {
    let formatted = '';
    let indent = 0;
    xml.split(/>\s*</).forEach((node, i) => {
      if (node.match(/^\/\w/)) indent--;
      formatted += '  '.repeat(Math.max(indent, 0));
      formatted += (i > 0 ? '<' : '') + node + (i < xml.split(/>\s*</).length - 1 ? '>' : '') + '\n';
      if (node.match(/^<?\w[^>]*[^/]$/) && !node.startsWith('?')) indent++;
    });
    return formatted.trim();
  }
})();
