// ==================== 🎯 可配置区（您只需修改这里） ====================

// 1. 核心日志定义 —— 全部视图只显示这些日志
//    注意：已将更具体的规则排在前面，避免重复匹配！
const LOG_DEFINITIONS = [
    ["Find vstreamer: ", '点击资源卡片', false],
    ["connections operation=\"create\"", 'vstreamer发送create信令', false],
    ["notify connection state update, endpoint: vxSoftR, state: outgoing, reason: normal, phase:", '建立连接', false],
    ["notify connection state update, endpoint: vxSoftR, state: activing", '连接激活中', false],
    ["notify connection state update, endpoint: vxSoftR, state: established", '连接已建立', false],

    // 主屏相关 —— 先匹配完成，再匹配开始
    ["primary VideoDisplay start finish.", 'VideoDisplay主屏start完成', false],
    ["): primary VideoDisplay start", '主屏start', false],

    ["Send primary resolution:", '发送主分辨率', false],
    ["primary get VideoCaptureSpecific ", 'VideoDisplay接收S回复主屏分辨率', false],
    ["primary, notify ACK", '主分辨率ACK通知', false],
    ["[0]first display, cost", '第一帧显示', false],
    ["primary decode first frame:", '主屏第一帧解码完成', false],
    ["send connect command to vstreamer, initialize and communicate with CAM cost", 'vxSoftR发送连接信息给vstreamer', false],

    // 正则表达式规则
    ["generate offer display stream type : dst=(\\d+)", '上报R解码能力', true],
    ["generate offer aux using : dau=0", '上报能力，扩展屏不启用', false],
    ["recv answer stream type  : kEventNegotiateStreamType :(\\d+)", '接收S编码能力', true],

    // 扩展屏相关 —— 先匹配完成，再匹配开始
    ["aux VideoDisplay start finish.", 'VideoDisplay扩展屏start完成', false],
    ["): aux VideoDisplay start", 'VideoDisplay扩展屏start', false],
    ["aux report plugout :", '扩展屏上报显示器拨出信息', false],

    // 音频/麦克风/输入 —— 先匹配完成，再匹配开始
    ["interface MicCapture start, cost", 'MicCapture启动完成', false],
    ["MicCapture start. ", 'MicCapture启动', false],
    ["interface AudioDisplay start, cost", 'AudioDisplay启动完成', false],
    ["interface InputCapture start, cost ", 'InputCapture启动完成', false],

    // 能力协商
    ["local format:\\s*([^,\\s]+)\\s*,\\s*remote format:\\s*(\\S+)", '硬核能力协商结果', true],
];

// 特殊规则（仅对核心日志生效）
const SPECIAL_RULE = {
    pattern: "Send primary resolution:",
    mustBeAfter: "[0]interface VideoDisplay start, cost"
};

// 流程起始标记（核心日志）
const PROCESS_START_PATTERN = "Find vstreamer: ";

// 是否启用“其他vstreamer日志”捕获（包含vstreamer但未被任何规则匹配的行）
const ENABLE_OTHER_VSTREAMER_LOGS = true;

// --------------------------------------------------------------------
// 🌟 2. 自定义日志规则（不会出现在「全部」视图中）
//    标签必须以「分组名称 - 」开头，例如「简易流程 - 点击资源卡片」
// --------------------------------------------------------------------
const OTHER_LOG_RULES = [
    // ===== 简易流程分组（您要求的5条日志）=====
    { pattern: "Find vstreamer: ", label: "简易流程 - 点击资源卡片", isRegex: false },
    { pattern: "connections operation=\"create\"", label: "简易流程 - vstreamer发送create信令", isRegex: false },
    { pattern: "notify connection state update, endpoint: vxSoftR, state: outgoing, reason: normal, phase:", label: "简易流程 - 建立连接", isRegex: false },
    { pattern: "[0]interface VideoDisplay start, cost", label: "简易流程 - VideoDisplay启动", isRegex: false },
    { pattern: "[0]first display, cost", label: "简易流程 - 第一帧显示", isRegex: false },
    { pattern: "[0]interface VideoDisplay start, cost", label: "邱奕番 - VideoDisplay启动", isRegex: false },
    { pattern: "[0]first display, cost", label: "邱奕番 - 第一帧显示", isRegex: false },

    // ===== 以后您可以继续在此添加其他分组 =====
    // { pattern: "network error", label: "网络流程 - 网络错误", isRegex: false },
];

// --------------------------------------------------------------------
// 🌟 3. 导航栏按钮配置（“全部”按钮已固定）
//    对于核心日志，直接写日志标签（如“点击资源卡片”）—— 精确匹配
//    对于自定义分组，写分组名称（如“简易流程”）—— 自动前缀匹配
// --------------------------------------------------------------------
const NAVIGATION_FILTERS = [
    '点击资源卡片',           // 核心日志精确匹配
    '硬核能力协商结果',       // 核心日志精确匹配
    '其他vstreamer日志',     // 其他vstreamer日志精确匹配（如果启用）
    '简易流程',             // 自定义分组，自动匹配所有以“简易流程 - ”开头的标签
    '邱奕番'
    // 以后添加新分组，直接在这里加名称即可
];

// ==================== 以下为内部逻辑，请勿修改 ====================
// ==================== 已完美整合独立匹配与导航 ====================

// ---------- DOM 元素 ----------
const dropZone = document.getElementById('dropZone');
const fileInput = document.getElementById('fileInput');
const browseBtn = document.getElementById('browseBtn');
const resultsContainer = document.getElementById('resultsContainer');
const resultsTableContainer = document.getElementById('resultsTableContainer');
const fileInfoBar = document.getElementById('fileInfoBar');
const loadingOverlay = document.getElementById('loadingOverlay');
const progressFill = document.getElementById('progressFill');
const progressText = document.getElementById('progressText');
const logViewerPanel = document.getElementById('logViewerPanel');
const logViewerContent = document.getElementById('logViewerContent');
const closeViewerBtn = document.getElementById('closeViewerBtn');
const exportBtn = document.getElementById('exportBtn');
const clearBtn = document.getElementById('clearBtn');
const replaceBtn = document.getElementById('replaceBtn');
const analysisPanel = document.getElementById('analysisPanel');
const filterNavScroll = document.getElementById('filterNavScroll');

// ---------- 全局状态 ----------
let currentFile = null;
let originalLogLines = [];
let processGroups = [];
let selectedLogItem = null;
let selectedRow = null;
let currentFilter = '全部';
const coreLabelSet = new Set(); // 存放所有核心日志标签，用于精确匹配判断

const TIME_REGEX = /\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2} \d{6})\]/;

// ---------- 工具函数 ----------
function convertTimeToStamp(timeStr) {
    try {
        const [datePart, timePart, microSeconds] = timeStr.split(' ');
        const [year, month, day] = datePart.split('-').map(Number);
        const [hour, minute, second] = timePart.split(':').map(Number);
        const milliseconds = parseInt(microSeconds) / 1000;
        const date = new Date(year, month - 1, day, hour, minute, second, milliseconds);
        return date.getTime();
    } catch (e) {
        console.error("时间解析错误:", timeStr, e);
        return 0;
    }
}

function formatTimeDiff(diffMs) {
    if (diffMs === 0) return "0ms";
    if (diffMs < 1000) return `${Math.round(diffMs)}ms`;
    if (diffMs < 60000) return `${(diffMs / 1000).toFixed(1)}s`;
    const minutes = Math.floor(diffMs / 60000);
    const remainingSeconds = Math.floor((diffMs % 60000) / 1000);
    return remainingSeconds === 0 ? `${minutes}min` : `${minutes}min ${remainingSeconds}s`;
}

function findNearestTimeStamp(timeStamps, currentIndex) {
    for (let i = currentIndex - 1; i >= 0 && i >= currentIndex - 10; i--) if (timeStamps[i]) return timeStamps[i];
    for (let i = currentIndex + 1; i < timeStamps.length && i <= currentIndex + 10; i++) if (timeStamps[i]) return timeStamps[i];
    return null;
}

function generateColorForLabel(label) {
    let hash = 0;
    for (let i = 0; i < label.length; i++) hash = label.charCodeAt(i) + ((hash << 5) - hash);
    const h = Math.abs(hash % 360);
    const s = 70 + Math.abs(hash % 20);
    const l = 50 + Math.abs(hash % 10);
    return `hsl(${h}, ${s}%, ${l}%)`;
}

// ---------- 导航栏构建 ----------
function buildNavigationFromConfig() {
    while (filterNavScroll.children.length > 1) {
        filterNavScroll.removeChild(filterNavScroll.lastChild);
    }
    NAVIGATION_FILTERS.forEach(label => {
        const btn = document.createElement('button');
        btn.className = 'filter-nav-item';
        btn.setAttribute('data-filter', label);
        btn.textContent = label;
        filterNavScroll.appendChild(btn);
    });
    setActiveFilter('全部');
}

function setActiveFilter(filterValue) {
    const btns = filterNavScroll.querySelectorAll('.filter-nav-item');
    btns.forEach(btn => {
        const filter = btn.getAttribute('data-filter');
        if (filter === filterValue) btn.classList.add('active');
        else btn.classList.remove('active');
    });
    currentFilter = filterValue;
}

// 导航栏点击事件
filterNavScroll.addEventListener('click', (e) => {
    const btn = e.target.closest('.filter-nav-item');
    if (!btn) return;
    const filter = btn.getAttribute('data-filter');
    setActiveFilter(filter);
    renderTable();
});

// ---------- 核心解析（独立匹配：核心规则互斥，一行只匹配一个核心标签）----------
async function parseLogFileWithProgress(content, onProgress) {
    return new Promise((resolve, reject) => {
        try {
            const allLines = content.split('\n');
            const totalLines = allLines.length;
            const timeStamps = [];

            for (let i = 0; i < allLines.length; i++) {
                const match = allLines[i].match(TIME_REGEX);
                if (match) {
                    timeStamps[i] = {
                        timeStr: match[1],
                        timeStamp: convertTimeToStamp(match[1])
                    };
                }
                if (i % 100 === 0) {
                    setTimeout(() => onProgress(Math.round((i / totalLines) * 50)), 0);
                }
            }

            // 构建核心定义
            const coreDefinitions = LOG_DEFINITIONS.map(([pattern, label, isRegex]) => ({
                pattern: isRegex ? new RegExp(pattern) : pattern,
                label,
                isRegex,
                patternStr: pattern
            }));
            LOG_DEFINITIONS.forEach(([, label]) => coreLabelSet.add(label));

            // 构建自定义规则
            const otherRules = OTHER_LOG_RULES.map(rule => ({
                pattern: rule.isRegex ? new RegExp(rule.pattern) : rule.pattern,
                label: rule.label,
                isRegex: rule.isRegex,
                patternStr: rule.pattern
            }));

            const allLogs = [];

            for (let i = 0; i < allLines.length; i++) {
                const line = allLines[i];
                const lineNumber = i + 1;
                let timeInfo = timeStamps[i] || findNearestTimeStamp(timeStamps, i);
                const timeStr = timeInfo ? timeInfo.timeStr : '未知时间';
                const timeStamp = timeInfo ? timeInfo.timeStamp : 0;

                let matchedCore = false; // 标记是否已匹配核心日志

                // ---------- 1. 匹配核心日志（一行只匹配第一个命中的核心规则）----------
                for (const def of coreDefinitions) {
                    let isMatch = false;
                    let matchResult = null;
                    if (def.isRegex) {
                        const execRes = def.pattern.exec(line);
                        if (execRes) { isMatch = true; matchResult = execRes.slice(1); }
                    } else {
                        if (line.includes(def.pattern)) isMatch = true;
                    }
                    if (isMatch) {
                        matchedCore = true;
                        const logItem = {
                            content: line,
                            time: timeStr,
                            timeStamp,
                            label: def.label,
                            pattern: def.patternStr,
                            lineNumber,
                            originalIndex: i,
                            used: false,
                            isRegex: def.isRegex,
                            matchResult,
                            isCore: true,
                            detailedLabel: def.label
                        };
                        // 详细标签处理（正则捕获组）
                        if (def.isRegex && matchResult) {
                            if (def.patternStr.includes('local format')) {
                                logItem.detailedLabel = `硬核能力协商结果 R：${matchResult[0] || '?'}, S：${matchResult[1] || '?'}`;
                            } else if (def.patternStr.includes('generate offer display stream type')) {
                                logItem.detailedLabel = `上报R解码能力${matchResult[0] || '?'}`;
                            } else if (def.patternStr.includes('recv answer stream type')) {
                                logItem.detailedLabel = `接收S编码能力${matchResult[0] || '?'}`;
                            } else {
                                let detail = def.label;
                                for (let j = 0; j < matchResult.length; j++) {
                                    if (matchResult[j]) detail += ` (参数${j + 1}: ${matchResult[j]})`;
                                }
                                logItem.detailedLabel = detail;
                            }
                        }
                        allLogs.push(logItem);
                        break; // 核心规则只匹配第一个，跳出核心循环
                    }
                }

                // ---------- 2. 匹配自定义规则（与核心独立，即使匹配了核心也可以继续匹配自定义）----------
                for (const rule of otherRules) {
                    let isMatch = false;
                    if (rule.isRegex) {
                        if (rule.pattern.exec(line)) isMatch = true;
                    } else {
                        if (line.includes(rule.pattern)) isMatch = true;
                    }
                    if (isMatch) {
                        allLogs.push({
                            content: line,
                            time: timeStr,
                            timeStamp,
                            label: rule.label,
                            pattern: rule.patternStr,
                            lineNumber,
                            originalIndex: i,
                            used: false,
                            isRegex: rule.isRegex,
                            isCore: false,
                            detailedLabel: rule.label
                        });
                        // 不 break，允许一行匹配多条自定义规则（极少情况）
                    }
                }

                // ---------- 3. 其他vstreamer日志（仅当未匹配任何核心且未匹配任何自定义）----------
                if (ENABLE_OTHER_VSTREAMER_LOGS && line.includes('vstreamer')) {
                    const alreadyAdded = allLogs.some(log => log.originalIndex === i);
                    if (!alreadyAdded) {
                        allLogs.push({
                            content: line,
                            time: timeStr,
                            timeStamp,
                            label: '其他vstreamer日志',
                            pattern: 'other_vstreamer',
                            lineNumber,
                            originalIndex: i,
                            used: false,
                            isRegex: false,
                            isCore: false,
                            detailedLabel: '其他vstreamer日志'
                        });
                    }
                }

                if (i % 100 === 0) {
                    setTimeout(() => onProgress(50 + Math.round((i / totalLines) * 40)), 0);
                }
            }

            onProgress(90);
            // 构建流程（仅以核心日志的起始标记为依据）
            processGroups = buildProcessStructures(allLogs);
            onProgress(100);
            resolve(allLogs);
        } catch (error) {
            reject(error);
        }
    });
}

// ---------- 构建流程（仅使用核心日志中的起始标记）----------
function buildProcessStructures(logs) {
    logs.sort((a, b) => a.timeStamp - b.timeStamp);
    const processStarts = logs.filter(log => log.isCore === true && log.pattern === PROCESS_START_PATTERN);
    const processes = [];

    if (processStarts.length === 0) {
        const filtered = applySpecialRules(logs);
        if (filtered.length) {
            processes.push({
                id: 0,
                logs: filtered,
                startTime: filtered[0].timeStamp,
                lastLogTime: filtered[filtered.length - 1].timeStamp,
                collapsed: false
            });
        }
        return processes;
    }

    for (let i = 0; i < processStarts.length; i++) {
        const currentStart = processStarts[i];
        const nextStart = processStarts[i + 1];
        const startIndex = logs.findIndex(log => log.originalIndex === currentStart.originalIndex);
        const endIndex = nextStart ? logs.findIndex(log => log.originalIndex === nextStart.originalIndex) : logs.length;
        let procLogs = logs.slice(startIndex, endIndex);
        let filteredLogs = applySpecialRules(procLogs);
        if (filteredLogs.length) {
            processes.push({
                id: i,
                logs: filteredLogs,
                startTime: filteredLogs[0].timeStamp,
                lastLogTime: filteredLogs[filteredLogs.length - 1].timeStamp,
                collapsed: i > 0
            });
        }
    }

    processes.sort((a, b) => a.startTime - b.startTime);
    processes.forEach((process, index) => {
        process.id = index;
        process.collapsed = index > 0;
    });
    return processes;
}

// ---------- 特殊规则：仅对核心日志生效 ----------
function applySpecialRules(logs) {
    if (logs.length === 0) return [];
    const filteredLogs = [];
    let hasVideoDisplay = false;
    for (let i = 0; i < logs.length; i++) {
        const log = logs[i];
        if (log.isCore === true) {
            if (log.pattern === SPECIAL_RULE.mustBeAfter) {
                hasVideoDisplay = true;
                filteredLogs.push(log);
            } else if (log.pattern === SPECIAL_RULE.pattern) {
                if (hasVideoDisplay) filteredLogs.push(log);
                // 否则丢弃（不加入）
            } else {
                filteredLogs.push(log);
            }
        } else {
            // 非核心日志（自定义、其他vstreamer）直接保留
            filteredLogs.push(log);
        }
    }
    return filteredLogs;
}

// ---------- 智能筛选渲染（全部视图只显示核心，分组视图前缀匹配）----------
function renderTable() {
    resultsTableContainer.innerHTML = '';

    if (processGroups.length === 0) {
        resultsTableContainer.innerHTML = '<div class="no-results">未找到符合条件的日志</div>';
        return;
    }

    let totalMatchedInView = 0;

    processGroups.forEach((group, groupIndex) => {
        let filteredLogs = [];
        if (currentFilter === '全部') {
            // 全部视图：只显示 isCore === true 的日志
            filteredLogs = group.logs.filter(log => log.isCore === true);
        } else {
            // 非全部视图：智能匹配
            filteredLogs = group.logs.filter(log => {
                if (coreLabelSet.has(currentFilter)) {
                    // 核心标签精确匹配
                    return log.label === currentFilter;
                } else {
                    // 分组前缀匹配（如“简易流程”匹配所有以“简易流程 - ”开头的标签）
                    return log.label.startsWith(currentFilter + ' - ');
                }
            });
        }

        if (filteredLogs.length === 0) return;
        totalMatchedInView += filteredLogs.length;

        // ----- 构建流程UI -----
        const processGroupDiv = document.createElement('div');
        processGroupDiv.className = `process-group ${group.collapsed ? 'collapsed' : ''}`;
        processGroupDiv.dataset.groupIndex = groupIndex;

        const firstLogItem = filteredLogs[0];
        const lastLogItem = filteredLogs[filteredLogs.length - 1];
        let totalTimeStr = '';
        if (firstLogItem && lastLogItem && firstLogItem.timeStamp > 0 && lastLogItem.timeStamp > 0) {
            totalTimeStr = formatTimeDiff(lastLogItem.timeStamp - firstLogItem.timeStamp);
        }

        let timeInfo = '';
        if (firstLogItem.timeStamp > 0) {
            const date = new Date(firstLogItem.timeStamp);
            timeInfo = ` [${date.toLocaleTimeString('zh-CN', {
                hour12: false,
                hour: '2-digit',
                minute: '2-digit',
                second: '2-digit',
                fractionalSecondDigits: 3
            })}]`;
        }

        const processHeader = document.createElement('div');
        processHeader.className = 'process-header';
        processHeader.addEventListener('click', function (e) {
            if (!e.target.closest('.process-header-right')) {
                toggleProcessGroup(groupIndex);
            }
        });

        processHeader.innerHTML = `
            <div class="process-header-left">
                <span class="collapse-icon">${group.collapsed ? '▶' : '▼'}</span>
                <span>流程 ${groupIndex + 1}${timeInfo}</span>
            </div>
            <div class="process-header-right">
                <div class="process-stats">
                    <div class="process-stat">
                        <span>日志数:</span>
                        <span class="process-stat-value">${filteredLogs.length}</span>
                    </div>
                    <div class="process-stat">
                        <span>耗时:</span>
                        <span class="process-stat-value">${totalTimeStr}</span>
                    </div>
                </div>
                <span class="process-number">#${groupIndex + 1}</span>
            </div>
        `;
        processGroupDiv.appendChild(processHeader);

        const tableContainer = document.createElement('div');
        tableContainer.className = 'process-table-container';

        const table = document.createElement('table');
        table.className = 'analysis-table';

        const thead = document.createElement('thead');
        thead.innerHTML = `
            <tr>
                <th>日志类型</th>
                <th>时间</th>
                <th>时间差</th>
                <th>行号</th>
            </tr>
        `;
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        const baseTime = firstLogItem.timeStamp;

        filteredLogs.forEach((log, idx) => {
            let timeDiffHtml = '-';
            let diffValid = false;
            let isZero = false;
            if (baseTime > 0 && log.timeStamp > 0) {
                const diffMs = log.timeStamp - baseTime;
                diffValid = true;
                const formatted = formatTimeDiff(diffMs);
                isZero = (diffMs === 0);
                timeDiffHtml = `<div class="diff-value ${isZero ? 'zero' : ''}">${formatted}</div>`;
            }

            const badgeColor = generateColorForLabel(log.label);
            const displayLabel = log.detailedLabel || log.label;

            const row = document.createElement('tr');
            row.dataset.logIndex = log.originalIndex;
            row.dataset.processIndex = groupIndex;

            row.innerHTML = `
                <td class="log-type-cell">
                    <span class="log-badge" style="background-color: ${badgeColor}">${idx + 1}</span>
                    ${displayLabel}
                </td>
                <td class="log-time-cell">${log.time || '-'}</td>
                <td class="log-diff-cell">${timeDiffHtml}</td>
                <td class="log-line-cell">
                    <span class="line-number">${log.lineNumber}</span>
                </td>
            `;

            row.addEventListener('click', function (e) {
                e.stopPropagation();
                if (selectedRow) selectedRow.classList.remove('selected');
                this.classList.add('selected');
                selectedRow = this;
                selectedLogItem = log;
                showLogInViewer(log.originalIndex);
            });

            tbody.appendChild(row);
        });

        table.appendChild(tbody);
        tableContainer.appendChild(table);
        processGroupDiv.appendChild(tableContainer);
        resultsTableContainer.appendChild(processGroupDiv);
    });

    if (totalMatchedInView === 0) {
        resultsTableContainer.innerHTML = `<div class="no-results">当前筛选“${currentFilter}”下无日志</div>`;
    }

    document.getElementById('totalLogs').textContent = originalLogLines.length;
    document.getElementById('matchedLogs').textContent = totalMatchedInView;
}

// 切换流程折叠状态
function toggleProcessGroup(groupIndex) {
    if (processGroups[groupIndex]) {
        processGroups[groupIndex].collapsed = !processGroups[groupIndex].collapsed;
        const element = document.querySelector(`.process-group[data-group-index="${groupIndex}"]`);
        if (element) {
            element.classList.toggle('collapsed');
            const icon = element.querySelector('.collapse-icon');
            if (icon) icon.textContent = processGroups[groupIndex].collapsed ? '▶' : '▼';
        }
    }
}

// ---------- 日志查看器 ----------
function showLogInViewer(lineIndex) {
    analysisPanel.classList.add('narrow');
    logViewerPanel.classList.add('active');
    renderLogViewer();
    setTimeout(() => scrollToLine(lineIndex), 100);
}

function hideLogViewer() {
    analysisPanel.classList.remove('narrow');
    logViewerPanel.classList.remove('active');
    if (selectedRow) {
        selectedRow.classList.remove('selected');
        selectedRow = null;
    }
    selectedLogItem = null;
}

function renderLogViewer() {
    logViewerContent.innerHTML = '';
    originalLogLines.forEach((line, index) => {
        const lineContainer = document.createElement('div');
        lineContainer.className = 'log-line-container';
        lineContainer.dataset.lineNumber = index + 1;
        if (selectedLogItem && index === selectedLogItem.originalIndex) {
            lineContainer.classList.add('highlighted');
        }
        const lineNumberSpan = document.createElement('span');
        lineNumberSpan.className = 'line-number';
        lineNumberSpan.textContent = (index + 1).toString().padStart(4, ' ');
        const lineContentSpan = document.createElement('span');
        lineContentSpan.className = 'line-content';
        lineContentSpan.textContent = line || ' ';
        lineContainer.appendChild(lineNumberSpan);
        lineContainer.appendChild(lineContentSpan);
        logViewerContent.appendChild(lineContainer);
    });
}

function scrollToLine(lineIndex) {
    const lineElements = logViewerContent.querySelectorAll('.log-line-container');
    if (lineElements[lineIndex]) {
        lineElements[lineIndex].scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

function handleKeyboardShortcuts(e) {
    if (!logViewerPanel.classList.contains('active')) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (e.key === 'Escape') hideLogViewer();
}

// ---------- 导出当前视图 ----------
function exportResults() {
    if (processGroups.length === 0) {
        alert('没有可导出的数据！');
        return;
    }

    let exportContent = `vstreamer日志解析结果 (筛选条件: ${currentFilter})\n`;
    exportContent += `生成时间: ${new Date().toLocaleString()}\n`;
    exportContent += `文件: ${currentFile ? currentFile.name : '未知文件'}\n`;
    exportContent += `总日志行数: ${originalLogLines.length}\n`;
    exportContent += `日志配置数量: ${LOG_DEFINITIONS.length}\n`;
    exportContent += `自定义规则数量: ${OTHER_LOG_RULES.length}\n\n`;

    processGroups.forEach((group, groupIndex) => {
        let filtered = [];
        if (currentFilter === '全部') filtered = group.logs.filter(l => l.isCore === true);
        else {
            if (coreLabelSet.has(currentFilter)) filtered = group.logs.filter(l => l.label === currentFilter);
            else filtered = group.logs.filter(l => l.label.startsWith(currentFilter + ' - '));
        }
        if (filtered.length === 0) return;

        exportContent += `\n${'='.repeat(80)}\n`;
        exportContent += `流程 ${groupIndex + 1}\n`;
        exportContent += `开始时间: ${filtered[0].timeStamp > 0 ? new Date(filtered[0].timeStamp).toLocaleString() : '未知'}\n`;
        exportContent += `日志数: ${filtered.length}\n`;
        exportContent += `${'='.repeat(80)}\n\n`;

        filtered.forEach((log, idx) => {
            const diffMs = log.timeStamp - filtered[0].timeStamp;
            const diffStr = (diffMs > 0) ? formatTimeDiff(diffMs) : '0ms';
            exportContent += `${idx + 1}. ${log.label}:\n`;
            if (log.detailedLabel && log.detailedLabel !== log.label) {
                exportContent += `     详细: ${log.detailedLabel}\n`;
            }
            exportContent += `     时间: ${log.time}\n`;
            exportContent += `     行号: #${log.lineNumber}\n`;
            exportContent += `     时间差: ${diffStr}\n`;
            exportContent += `     内容: ${log.content}\n\n`;
        });
    });

    const blob = new Blob([exportContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vstreamer_${currentFilter}_${new Date().getTime()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ---------- 重置应用状态 ----------
function clearResults() {
    if (confirm('确定要清除所有解析结果吗？')) {
        resetAppState();
    }
}

function resetAppState() {
    processGroups = [];
    originalLogLines = [];
    currentFile = null;
    selectedLogItem = null;
    selectedRow = null;

    resultsContainer.classList.remove('active');
    dropZone.style.display = 'flex';
    fileInfoBar.classList.remove('active');
    resultsTableContainer.innerHTML = '<div class="no-results">请上传日志文件开始解析</div>';
    hideLogViewer();

    document.getElementById('totalLogs').textContent = '0';
    document.getElementById('matchedLogs').textContent = '0';
    fileInput.value = '';

    // 重置导航栏
    buildNavigationFromConfig();
    currentFilter = '全部';
}

// ---------- 文件处理 ----------
function preventDefaults(e) {
    e.preventDefault();
    e.stopPropagation();
}

function handleDrop(e) {
    const files = e.dataTransfer.files;
    if (files.length > 0) {
        const file = files[0];
        if (file.type === 'text/plain' || file.name.endsWith('.log') || file.name.endsWith('.txt')) {
            processFile(file);
        } else {
            alert('请选择.txt或.log格式的日志文件！');
        }
    }
}

function handleFileSelect(e) {
    const file = e.target.files[0];
    if (file) processFile(file);
}

async function processFile(file) {
    fileInput.value = '';
    currentFile = file;

    loadingOverlay.style.display = 'flex';
    progressFill.style.width = '0%';
    progressText.textContent = '0%';

    updateFileInfo(file);

    try {
        const content = await readFileAsText(file);
        originalLogLines = content.split('\n');

        await parseLogFileWithProgress(content, (progress) => {
            progressFill.style.width = `${progress}%`;
            progressText.textContent = `${progress}%`;
        });

        loadingOverlay.style.display = 'none';
        resultsContainer.classList.add('active');
        dropZone.style.display = 'none';

        // 构建导航栏（使用配置）
        buildNavigationFromConfig();
        currentFilter = '全部';
        renderTable();
    } catch (error) {
        loadingOverlay.style.display = 'none';
        alert('文件处理失败: ' + error.message);
        console.error('文件处理错误:', error);
    }
}

function readFileAsText(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = function (e) { resolve(e.target.result); };
        reader.onerror = function () { reject(new Error('文件读取失败')); };
        reader.readAsText(file, 'UTF-8');
    });
}

function updateFileInfo(file) {
    document.getElementById('currentFileName').textContent = file.name;
    fileInfoBar.classList.add('active');
}

// ---------- 初始化事件监听器 ----------
function initEventListeners() {
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, preventDefaults, false);
        resultsContainer.addEventListener(eventName, preventDefaults, false);
    });

    ['dragenter', 'dragover'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.add('drag-over'), false);
        resultsContainer.addEventListener(eventName, () => {
            if (resultsContainer.classList.contains('active')) resultsContainer.classList.add('drag-over');
        }, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropZone.addEventListener(eventName, () => dropZone.classList.remove('drag-over'), false);
        resultsContainer.addEventListener(eventName, () => resultsContainer.classList.remove('drag-over'), false);
    });

    dropZone.addEventListener('drop', handleDrop, false);
    resultsContainer.addEventListener('drop', handleDrop, false);

    browseBtn.addEventListener('click', () => fileInput.click());
    replaceBtn.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', handleFileSelect);

    closeViewerBtn.addEventListener('click', hideLogViewer);
    exportBtn.addEventListener('click', exportResults);
    clearBtn.addEventListener('click', clearResults);

    document.addEventListener('keydown', handleKeyboardShortcuts);
}

// ---------- 启动应用 ----------
initEventListeners();
buildNavigationFromConfig();

console.log('🎉 导航分组专业版（去重修复）已启动！');
console.log('📌 核心日志数量:', LOG_DEFINITIONS.length);
console.log('📦 自定义规则数量:', OTHER_LOG_RULES.length);
console.log('🧭 导航栏配置:', NAVIGATION_FILTERS);
console.log('✅ 核心规则已按优先级排序，同一行日志不会重复匹配！');