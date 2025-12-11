class MultiThreadDownloader {
    constructor() {
        this.url = '';
        this.threadCount = 4;
        this.fileSize = 0;
        this.chunks = [];
        this.downloaded = 0;
        this.startTime = null;
        this.isDownloading = false;
        this.isPaused = false;
        this.controllers = [];
        this.threadProgress = [];
        this.speedHistory = [];
        
        // 初始化UI元素
        this.initElements();
        this.bindEvents();
        this.updateThreadDisplay();
    }

    initElements() {
        this.urlInput = document.getElementById('urlInput');
        this.threadsInput = document.getElementById('threadsInput');
        this.threadsValue = document.getElementById('threadsValue');
        this.downloadBtn = document.getElementById('downloadBtn');
        this.pauseBtn = document.getElementById('pauseBtn');
        this.resetBtn = document.getElementById('resetBtn');
        
        // 新增的UI元素
        this.headersPreset = document.getElementById('headersPreset');
        this.customHeadersGroup = document.getElementById('customHeadersGroup');
        this.customHeaders = document.getElementById('customHeaders');
        this.debugLogging = document.getElementById('debugLogging');
        this.enableLogDownload = document.getElementById('enableLogDownload');
        this.downloadLogBtn = document.getElementById('downloadLogBtn');
        
        // 进度显示元素
        this.overallProgress = document.getElementById('overallProgress');
        this.downloadSpeed = document.getElementById('downloadSpeed');
        this.downloadedSize = document.getElementById('downloadedSize');
        this.timeRemaining = document.getElementById('timeRemaining');
        this.overallProgressBar = document.querySelector('#overallProgressBar .progress-fill');
        
        // 信息显示元素
        this.hostname = document.getElementById('hostname');
        this.fileType = document.getElementById('fileType');
        this.fileSizeElem = document.getElementById('fileSize');
        this.startTimeElem = document.getElementById('startTime');
        this.durationElem = document.getElementById('duration');
        this.statusElem = document.getElementById('status');
        
        // 线程容器和日志容器
        this.threadsContainer = document.getElementById('threadsContainer');
        this.logContainer = document.getElementById('logContainer');
        
        // 日志记录
        this.allLogs = [];
    }

    bindEvents() {
        // 线程滑块事件
        this.threadsInput.addEventListener('input', () => {
            this.threadCount = parseInt(this.threadsInput.value);
            this.threadsValue.textContent = this.threadCount;
            this.updateThreadDisplay();
        });

        // 示例URL点击事件
        document.querySelectorAll('.example-url').forEach(el => {
            el.addEventListener('click', (e) => {
                this.urlInput.value = e.target.dataset.url;
            });
        });

        // 请求头预设选择事件
        this.headersPreset.addEventListener('change', () => {
            this.handleHeadersPresetChange();
        });

        // 调试日志复选框事件
        this.debugLogging.addEventListener('change', () => {
            this.updateDebugLogging();
        });

        // 允许下载日志复选框事件
        this.enableLogDownload.addEventListener('change', () => {
            this.updateLogDownloadButton();
        });

        // 下载日志按钮事件
        this.downloadLogBtn.addEventListener('click', () => {
            this.downloadLogFile();
        });

        // 下载按钮事件
        this.downloadBtn.addEventListener('click', () => {
            if (this.isDownloading && !this.isPaused) {
                this.pauseDownload();
            } else if (this.isDownloading && this.isPaused) {
                this.resumeDownload();
            } else {
                this.startDownload();
            }
        });

        // 暂停按钮事件
        this.pauseBtn.addEventListener('click', () => {
            if (this.isPaused) {
                this.resumeDownload();
            } else {
                this.pauseDownload();
            }
        });

        // 重置按钮事件
        this.resetBtn.addEventListener('click', () => {
            this.resetDownload();
        });
        
        // 初始化UI状态
        this.handleHeadersPresetChange();
        this.updateLogDownloadButton();
    }

    updateThreadDisplay() {
        // 清空线程容器
        this.threadsContainer.innerHTML = '';
        
        if (this.isDownloading) {
            // 显示实际线程进度
            for (let i = 0; i < this.threadCount; i++) {
                const progress = this.threadProgress[i] || 0;
                this.createThreadProgressElement(i, progress);
            }
        } else {
            // 显示占位符
            const placeholder = document.createElement('div');
            placeholder.className = 'thread-placeholder';
            placeholder.innerHTML = '<p>下载开始后，这里将显示每个线程的进度</p>';
            this.threadsContainer.appendChild(placeholder);
        }
    }

    createThreadProgressElement(threadId, progress) {
        const threadElem = document.createElement('div');
        threadElem.className = 'thread-progress-item';
        threadElem.innerHTML = `
            <div class="thread-header">
                <span class="thread-id">线程 ${threadId + 1}</span>
                <span class="thread-status status-active">下载中</span>
            </div>
            <div class="thread-progress-bar">
                <div class="thread-progress-fill" style="width: ${progress}%"></div>
            </div>
            <div class="thread-details">
                <span class="thread-progress-text">${progress.toFixed(1)}%</span>
                <span class="thread-speed">0 KB/s</span>
            </div>
        `;
        this.threadsContainer.appendChild(threadElem);
    }

    async startDownload() {
        this.url = this.urlInput.value.trim();
        
        if (!this.url) {
            this.addLog('请输入有效的URL', 'error');
            return;
        }

        try {
            this.addLog(`开始下载: ${this.url}`, 'info');
            this.setStatus('正在获取文件信息...');
            
            // DNS预解析和预连接优化
            await this.optimizeDNSAndConnections();
            
            // 获取文件信息
            await this.getFileInfo();
            
            // 检查是否支持Range请求
            await this.checkRangeSupport();
            
            // 初始化下载
            this.isDownloading = true;
            this.isPaused = false;
            this.startTime = new Date();
            this.downloaded = 0;
            this.chunks = new Array(this.threadCount);
            this.threadProgress = new Array(this.threadCount).fill(0);
            this.controllers = new Array(this.threadCount);
            
            // 更新UI状态
            this.downloadBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
            this.pauseBtn.disabled = false;
            this.urlInput.disabled = true;
            this.threadsInput.disabled = true;
            
            this.setStatus('下载中...');
            this.updateThreadDisplay();
            this.updateInfoDisplay();
            
            // 开始所有线程下载
            this.startAllThreads();
            
        } catch (error) {
            this.addLog(`错误: ${error.message}`, 'error');
            
            // 提供更详细的错误信息
            if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
                this.addLog('可能的原因:', 'error');
                this.addLog('1. CORS限制: 目标服务器不允许跨域请求', 'error');
                this.addLog('2. 服务器不支持Range请求（多线程下载必需）', 'error');
                this.addLog('3. 网络连接问题', 'error');
                this.addLog('解决方案:', 'info');
                this.addLog('• 尝试使用其他URL', 'info');
                this.addLog('• 使用浏览器扩展禁用CORS（仅用于测试）', 'info');
                this.addLog('• 减少线程数或使用单线程模式', 'info');
            }
            
            this.setStatus('下载失败');
            this.resetUI();
        }
    }
    
    async optimizeDNSAndConnections() {
        try {
            const urlObj = new URL(this.url);
            const hostname = urlObj.hostname;
            
            // 检查是否已经有缓存
            if (!this.dnsCache) {
                this.dnsCache = new Map();
            }
            
            // 如果不在缓存中，进行预解析
            if (!this.dnsCache.has(hostname)) {
                this.addLog(`正在优化 ${hostname} 的连接...`, 'info');
                
                // 1. DNS预解析
                const dnsPrefetch = document.createElement('link');
                dnsPrefetch.rel = 'dns-prefetch';
                dnsPrefetch.href = `//${hostname}`;
                document.head.appendChild(dnsPrefetch);
                
                // 2. 预连接（包括DNS、TCP和TLS）
                const preconnect = document.createElement('link');
                preconnect.rel = 'preconnect';
                preconnect.href = `//${hostname}`;
                document.head.appendChild(preconnect);
                
                // 对于HTTPS，还可以预连接HTTPS版本
                if (urlObj.protocol === 'https:') {
                    const preconnectHTTPS = document.createElement('link');
                    preconnectHTTPS.rel = 'preconnect';
                    preconnectHTTPS.href = `https://${hostname}`;
                    preconnectHTTPS.crossOrigin = 'anonymous';
                    document.head.appendChild(preconnectHTTPS);
                }
                
                // 3. 预获取（可选，但可能对后续请求有帮助）
                const prefetch = document.createElement('link');
                prefetch.rel = 'prefetch';
                prefetch.href = this.url;
                prefetch.as = 'fetch';
                document.head.appendChild(prefetch);
                
                // 缓存这个域名
                this.dnsCache.set(hostname, {
                    dnsPrefetch,
                    preconnect,
                    prefetch,
                    timestamp: Date.now()
                });
                
                this.addLog(`已为 ${hostname} 设置DNS预解析和预连接`, 'success');
                
                // 给浏览器一点时间建立连接
                await new Promise(resolve => setTimeout(resolve, 100));
            } else {
                this.addLog(`使用缓存的DNS记录: ${hostname}`, 'info');
                // 更新缓存时间戳
                const cacheEntry = this.dnsCache.get(hostname);
                cacheEntry.timestamp = Date.now();
            }
            
        } catch (error) {
            this.addLog(`连接优化失败: ${error.message}`, 'warning');
            // 不阻止主流程，继续执行
        }
    }
    
    async checkRangeSupport() {
        // 检查服务器是否支持Range请求
        this.addLog('检查服务器Range支持...', 'info');
        
        try {
            const testResponse = await this.makeRequest(this.url, {
                headers: { 'Range': 'bytes=0-0' },
                mode: 'cors',
                credentials: 'omit'
            });
            
            if (testResponse.status === 206) {
                this.addLog('服务器支持Range请求，可以多线程下载', 'success');
                return true;
            } else if (testResponse.status === 200) {
                this.addLog('警告: 服务器可能不支持Range请求，多线程下载可能失败', 'warning');
                this.addLog('建议减少线程数或使用单线程', 'warning');
                return false;
            } else {
                throw new Error(`Range测试失败: ${testResponse.status}`);
            }
        } catch (error) {
            this.addLog(`Range支持检查失败: ${error.message}`, 'warning');
            this.addLog('多线程下载可能无法正常工作', 'warning');
            throw error;
        }
    }

    async getFileInfo() {
        try {
            // 尝试使用HEAD请求获取文件信息
            const response = await this.makeRequest(this.url, { 
                method: 'HEAD',
                mode: 'cors',
                credentials: 'omit'
            });
            
            if (!response.ok) {
                throw new Error(`HEAD请求失败: ${response.status} ${response.statusText}`);
            }
            
            this.fileSize = parseInt(response.headers.get('content-length')) || 0;
            const contentType = response.headers.get('content-type') || '未知';
            const urlObj = new URL(this.url);
            
            // 更新信息显示
            this.hostname.textContent = urlObj.hostname;
            this.fileType.textContent = contentType.split(';')[0];
            this.fileSizeElem.textContent = this.formatFileSize(this.fileSize);
            this.startTimeElem.textContent = new Date().toLocaleTimeString();
            
            this.addLog(`文件大小: ${this.formatFileSize(this.fileSize)}`, 'info');
            
            if (this.fileSize === 0) {
                this.addLog('警告: 文件大小未知，可能无法正常下载', 'warning');
            }
            
        } catch (error) {
            // HEAD请求失败，尝试使用GET请求获取部分信息（只获取头部）
            this.addLog(`HEAD请求失败: ${error.message}，尝试GET请求...`, 'warning');
            
            try {
                // 使用GET请求但只获取响应头
                const response = await this.makeRequest(this.url, {
                    method: 'GET',
                    headers: { 'Range': 'bytes=0-0' }, // 只请求第一个字节
                    mode: 'cors',
                    credentials: 'omit'
                });
                
                if (response.ok || response.status === 206) {
                    const contentLength = response.headers.get('content-length');
                    const contentType = response.headers.get('content-type') || '未知';
                    const urlObj = new URL(this.url);
                    
                    this.fileSize = parseInt(contentLength) || 0;
                    this.hostname.textContent = urlObj.hostname;
                    this.fileType.textContent = contentType.split(';')[0];
                    this.fileSizeElem.textContent = this.formatFileSize(this.fileSize);
                    this.startTimeElem.textContent = new Date().toLocaleTimeString();
                    
                    this.addLog(`通过GET获取到文件大小: ${this.formatFileSize(this.fileSize)}`, 'info');
                    
                    if (this.fileSize === 0) {
                        this.addLog('警告: 无法获取准确文件大小，将继续尝试下载', 'warning');
                    }
                } else {
                    throw new Error(`GET请求也失败: ${response.status} ${response.statusText}`);
                }
                
            } catch (getError) {
                // 如果GET也失败，设置默认值并继续
                this.addLog(`无法获取文件信息: ${getError.message}，将使用默认值继续`, 'warning');
                this.fileSize = 0;
                
                const urlObj = new URL(this.url);
                this.hostname.textContent = urlObj.hostname;
                this.fileType.textContent = '未知';
                this.fileSizeElem.textContent = '未知';
                this.startTimeElem.textContent = new Date().toLocaleTimeString();
                
                this.addLog('警告: 无法获取文件信息，将尝试直接下载（可能受CORS限制）', 'warning');
            }
        }
    }

    startAllThreads() {
        const chunkSize = Math.ceil(this.fileSize / this.threadCount);
        
        for (let i = 0; i < this.threadCount; i++) {
            const start = i * chunkSize;
            const end = Math.min(start + chunkSize - 1, this.fileSize - 1);
            
            if (start > end) continue;
            
            this.downloadChunk(i, start, end);
        }
        
        // 开始进度更新循环
        this.updateProgress();
    }

    async downloadChunk(threadId, start, end) {
        // 创建AbortController用于控制请求
        const controller = new AbortController();
        this.controllers[threadId] = controller;
        
        try {
            const response = await this.makeRequest(this.url, {
                headers: {
                    'Range': `bytes=${start}-${end}`
                },
                signal: controller.signal
            });
            
            if (!response.ok) {
                throw new Error(`线程 ${threadId + 1} 下载失败: ${response.status}`);
            }
            
            // 使用流式读取并收集数据片段，避免大内存分配
            const contentLength = end - start + 1;
            let receivedLength = 0;
            
            // 使用流式读取并收集数据片段
            const reader = response.body.getReader();
            const chunkParts = []; // 存储ArrayBuffer片段
            
            while (true) {
                if (this.isPaused) {
                    await new Promise(resolve => {
                        const checkPause = () => {
                            if (!this.isPaused) resolve();
                            else setTimeout(checkPause, 100);
                        };
                        checkPause();
                    });
                }
                
                const { done, value } = await reader.read();
                
                if (done) {
                    break;
                }
                
                receivedLength += value.length;
                chunkParts.push(value); // 直接存储ArrayBuffer片段
                
                // 更新线程进度
                const chunkProgress = (receivedLength / contentLength) * 100;
                this.threadProgress[threadId] = chunkProgress;
                
                // 更新总下载量
                this.downloaded += value.length;
            }
            
            // 存储数据块片段，不预先合并
            this.chunks[threadId] = {
                parts: chunkParts,
                size: receivedLength
            };
            
            this.addLog(`线程 ${threadId + 1} 下载完成 (${this.formatFileSize(receivedLength)})`, 'success');
            this.threadProgress[threadId] = 100;
            
            // 检查是否所有线程都完成
            this.checkCompletion();
            
        } catch (error) {
            if (error.name === 'AbortError') {
                this.addLog(`线程 ${threadId + 1} 已中止`, 'warning');
            } else {
                this.addLog(`线程 ${threadId + 1} 错误: ${error.message}`, 'error');
            }
        }
    }

    checkCompletion() {
        // 检查是否所有线程都完成（进度为100%）
        const allCompleted = this.threadProgress.every(progress => progress === 100);
        
        if (allCompleted && this.isDownloading) {
            this.completeDownload();
        }
    }

    async completeDownload() {
        this.isDownloading = false;
        
        // 合并所有数据块 - 使用流式合并避免内存不足
        this.addLog('正在合并文件...', 'info');
        this.setStatus('正在合并文件...');
        
        try {
            // 收集所有数据块的部分
            const allParts = [];
            let totalSize = 0;
            
            // 遍历所有线程的数据块
            for (const chunk of this.chunks) {
                if (chunk && chunk.parts) {
                    // 将每个线程的部分添加到总部分中
                    allParts.push(...chunk.parts);
                    totalSize += chunk.size;
                }
            }
            
            // 创建下载链接 - 直接使用部分数组创建Blob
            const blob = new Blob(allParts);
            const downloadUrl = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            
            // 获取文件名
            const filename = this.getFileNameFromUrl();
            link.download = filename;
            
            // 触发下载
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            // 清理URL对象
            setTimeout(() => URL.revokeObjectURL(downloadUrl), 100);
            
            // 更新UI - 添加明显的完成提示
            this.addLog('下载完成！文件已保存', 'success');
            this.addLog(`文件名: ${filename}`, 'success');
            this.addLog(`文件大小: ${this.formatFileSize(totalSize)}`, 'success');
            this.setStatus('下载完成');
            
            // 恢复按钮状态
            this.downloadBtn.innerHTML = '<i class="fas fa-rocket"></i> 开始新下载';
            this.downloadBtn.disabled = false;
            this.pauseBtn.disabled = true;
            this.pauseBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
            
            // 启用输入框
            this.urlInput.disabled = false;
            this.threadsInput.disabled = false;
            
            // 更新持续时间
            const duration = (new Date() - this.startTime) / 1000;
            this.durationElem.textContent = this.formatTime(duration);
            
            // 显示完成通知
            this.showCompletionNotification();
            
            // 清理内存
            this.chunks = [];
            this.threadProgress = [];
            
        } catch (error) {
            this.addLog(`合并文件时出错: ${error.message}`, 'error');
            this.setStatus('合并失败');
            
            // 尝试使用分块下载方式
            this.tryChunkedDownload();
        }
    }
    
    tryChunkedDownload() {
        this.addLog('尝试使用分块下载方式...', 'info');
        
        // 为每个数据块创建单独的下载链接
        let downloadedCount = 0;
        const totalChunks = this.chunks.filter(chunk => chunk !== undefined && chunk !== null).length;
        
        this.chunks.forEach((chunk, index) => {
            if (!chunk) return;
            
            try {
                const blob = new Blob([chunk]);
                const downloadUrl = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = downloadUrl;
                link.download = `${this.getFileNameFromUrl()}.part${index + 1}`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                
                setTimeout(() => URL.revokeObjectURL(downloadUrl), 100);
                
                downloadedCount++;
                this.addLog(`已下载第 ${index + 1}/${totalChunks} 部分`, 'success');
                
            } catch (error) {
                this.addLog(`下载第 ${index + 1} 部分失败: ${error.message}`, 'error');
            }
        });
        
        if (downloadedCount > 0) {
            this.addLog(`已成功下载 ${downloadedCount}/${totalChunks} 个文件部分，请使用其他工具合并`, 'warning');
            this.setStatus('部分完成');
        } else {
            this.addLog('分块下载也失败了，请减少线程数或下载较小的文件', 'error');
            this.setStatus('下载失败');
        }
        
        // 清理内存
        this.chunks = [];
        this.threadProgress = [];
    }
    
    showCompletionNotification() {
        // 创建一个完成通知
        const notification = document.createElement('div');
        notification.className = 'completion-notification';
        notification.innerHTML = `
            <div class="notification-content">
                <i class="fas fa-check-circle"></i>
                <div>
                    <h4>下载完成！</h4>
                    <p>文件已保存到您的设备</p>
                </div>
                <button class="notification-close">&times;</button>
            </div>
        `;
        
        document.body.appendChild(notification);
        
        // 添加样式
        const style = document.createElement('style');
        style.textContent = `
            .completion-notification {
                position: fixed;
                top: 20px;
                right: 20px;
                background: #2ecc71;
                color: white;
                padding: 15px 20px;
                border-radius: 8px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.15);
                z-index: 1000;
                animation: slideIn 0.3s ease;
                min-width: 300px;
            }
            .notification-content {
                display: flex;
                align-items: center;
                gap: 15px;
            }
            .notification-content i {
                font-size: 24px;
            }
            .notification-content h4 {
                margin: 0 0 5px 0;
                font-size: 16px;
            }
            .notification-content p {
                margin: 0;
                font-size: 14px;
                opacity: 0.9;
            }
            .notification-close {
                background: none;
                border: none;
                color: white;
                font-size: 20px;
                cursor: pointer;
                margin-left: auto;
                padding: 0;
                width: 24px;
                height: 24px;
                display: flex;
                align-items: center;
                justify-content: center;
                border-radius: 50%;
                transition: background 0.2s;
            }
            .notification-close:hover {
                background: rgba(255,255,255,0.2);
            }
            @keyframes slideIn {
                from {
                    transform: translateX(100%);
                    opacity: 0;
                }
                to {
                    transform: translateX(0);
                    opacity: 1;
                }
            }
        `;
        document.head.appendChild(style);
        
        // 添加关闭按钮事件
        notification.querySelector('.notification-close').addEventListener('click', () => {
            notification.style.animation = 'slideOut 0.3s ease';
            notification.style.transform = 'translateX(100%)';
            notification.style.opacity = '0';
            setTimeout(() => {
                if (notification.parentNode) {
                    notification.parentNode.removeChild(notification);
                }
                if (style.parentNode) {
                    style.parentNode.removeChild(style);
                }
            }, 300);
        });
        
        // 自动消失
        setTimeout(() => {
            if (notification.parentNode) {
                notification.style.animation = 'slideOut 0.3s ease';
                notification.style.transform = 'translateX(100%)';
                notification.style.opacity = '0';
                setTimeout(() => {
                    if (notification.parentNode) {
                        notification.parentNode.removeChild(notification);
                    }
                    if (style.parentNode) {
                        style.parentNode.removeChild(style);
                    }
                }, 300);
            }
        }, 5000);
    }

    pauseDownload() {
        this.isPaused = true;
        this.downloadBtn.innerHTML = '<i class="fas fa-play"></i> 继续';
        this.pauseBtn.innerHTML = '<i class="fas fa-play"></i> 继续';
        this.setStatus('已暂停');
        this.addLog('下载已暂停', 'warning');
        
        // 中止所有请求
        this.controllers.forEach(controller => {
            if (controller) controller.abort();
        });
    }

    resumeDownload() {
        this.isPaused = false;
        this.downloadBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
        this.pauseBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
        this.setStatus('下载中...');
        this.addLog('下载已恢复', 'info');
        
        // 重新开始下载
        this.startAllThreads();
    }

    resetDownload() {
        // 中止所有请求
        this.controllers.forEach(controller => {
            if (controller) controller.abort();
        });
        
        // 重置状态
        this.isDownloading = false;
        this.isPaused = false;
        this.downloaded = 0;
        this.fileSize = 0;
        this.chunks = [];
        this.threadProgress = [];
        
        // 重置UI
        this.resetUI();
        this.updateThreadDisplay();
        
        // 重置进度显示
        this.overallProgress.textContent = '0%';
        this.downloadSpeed.textContent = '0 KB/s';
        this.downloadedSize.textContent = '0 MB';
        this.timeRemaining.textContent = '--:--';
        this.overallProgressBar.style.width = '0%';
        
        // 重置信息显示
        this.hostname.textContent = '-';
        this.fileType.textContent = '-';
        this.fileSizeElem.textContent = '-';
        this.startTimeElem.textContent = '-';
        this.durationElem.textContent = '-';
        this.setStatus('等待开始');
        
        this.addLog('下载已重置', 'info');
    }

    resetUI() {
        this.downloadBtn.innerHTML = '<i class="fas fa-rocket"></i> 开始多线程下载';
        this.pauseBtn.innerHTML = '<i class="fas fa-pause"></i> 暂停';
        this.downloadBtn.disabled = false;
        this.pauseBtn.disabled = true;
        this.urlInput.disabled = false;
        this.threadsInput.disabled = false;
    }

    updateProgress() {
        if (!this.isDownloading) return;
        
        // 计算下载速度
        const now = new Date();
        const elapsed = (now - this.startTime) / 1000; // 秒
        
        if (elapsed > 0) {
            const speed = this.downloaded / elapsed; // 字节/秒
            
            // 保存速度历史用于平滑显示
            this.speedHistory.push(speed);
            if (this.speedHistory.length > 10) this.speedHistory.shift();
            
            const avgSpeed = this.speedHistory.reduce((a, b) => a + b, 0) / this.speedHistory.length;
            
            // 更新速度显示
            this.downloadSpeed.textContent = this.formatFileSize(avgSpeed) + '/s';
            
            // 计算剩余时间
            if (speed > 0 && this.fileSize > 0) {
                const remaining = (this.fileSize - this.downloaded) / speed;
                this.timeRemaining.textContent = this.formatTime(remaining);
            }
        }
        
        // 更新总体进度
        const overallProgress = this.fileSize > 0 ? (this.downloaded / this.fileSize) * 100 : 0;
        this.overallProgress.textContent = overallProgress.toFixed(1) + '%';
        this.overallProgressBar.style.width = overallProgress + '%';
        
        // 更新已下载大小
        this.downloadedSize.textContent = this.formatFileSize(this.downloaded);
        
        // 更新线程进度条
        this.updateThreadProgressBars();
        
        // 继续更新
        requestAnimationFrame(() => this.updateProgress());
    }

    updateThreadProgressBars() {
        const threadBars = document.querySelectorAll('.thread-progress-fill');
        threadBars.forEach((bar, index) => {
            if (this.threadProgress[index] !== undefined) {
                bar.style.width = this.threadProgress[index] + '%';
                
                // 更新进度文本
                const textElem = bar.parentElement.nextElementSibling.querySelector('.thread-progress-text');
                if (textElem) {
                    textElem.textContent = this.threadProgress[index].toFixed(1) + '%';
                }
            }
        });
    }

    updateInfoDisplay() {
        if (this.startTime) {
            const now = new Date();
            const duration = (now - this.startTime) / 1000;
            this.durationElem.textContent = this.formatTime(duration);
        }
    }

    addLog(message, type = 'info') {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const logEntry = document.createElement('div');
        logEntry.className = `log-entry ${type}`;
        logEntry.innerHTML = `
            <span class="log-time">[${time}]</span>
            <span class="log-message">${message}</span>
        `;
        
        this.logContainer.appendChild(logEntry);
        this.logContainer.scrollTop = this.logContainer.scrollHeight;
    }

    setStatus(status) {
        this.statusElem.textContent = status;
    }

    getFileNameFromUrl() {
        const url = new URL(this.url);
        const pathname = url.pathname;
        const filename = pathname.substring(pathname.lastIndexOf('/') + 1);
        return filename || 'download';
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 B';
        
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    formatTime(seconds) {
        if (seconds === Infinity || isNaN(seconds)) return '--:--';
        
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        const secs = Math.floor(seconds % 60);
        
        if (hours > 0) {
            return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
        } else {
            return `${minutes}:${secs.toString().padStart(2, '0')}`;
        }
    }

    // 新增方法：处理请求头预设变化
    handleHeadersPresetChange() {
        const preset = this.headersPreset.value;
        
        if (preset === 'custom') {
            this.customHeadersGroup.style.display = 'block';
        } else {
            this.customHeadersGroup.style.display = 'none';
            
            // 根据预设自动填充示例
            if (preset === 'browser') {
                this.customHeaders.value = JSON.stringify({
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
                    "Accept-Encoding": "gzip, deflate, br",
                    "Connection": "keep-alive",
                    "Upgrade-Insecure-Requests": "1"
                }, null, 2);
            } else if (preset === 'mobile') {
                this.customHeaders.value = JSON.stringify({
                    "User-Agent": "Mozilla/5.0 (Linux; Android 10; SM-G973F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,image/apng,*/*;q=0.8",
                    "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
                    "Accept-Encoding": "gzip, deflate, br",
                    "Connection": "keep-alive"
                }, null, 2);
            } else if (preset === 'curl') {
                this.customHeaders.value = JSON.stringify({
                    "User-Agent": "curl/7.81.0",
                    "Accept": "*/*"
                }, null, 2);
            } else if (preset === 'none') {
                this.customHeaders.value = '';
            }
        }
    }

    // 获取当前请求头配置
    getCurrentHeaders() {
        const preset = this.headersPreset.value;
        
        if (preset === 'custom') {
            try {
                const headersText = this.customHeaders.value.trim();
                if (headersText) {
                    return JSON.parse(headersText);
                }
            } catch (error) {
                this.addLog(`自定义请求头JSON格式错误: ${error.message}`, 'error');
                return {};
            }
        } else if (preset === 'browser' || preset === 'mobile' || preset === 'curl') {
            try {
                return JSON.parse(this.customHeaders.value);
            } catch (error) {
                // 如果解析失败，返回空对象
                return {};
            }
        }
        
        return {}; // 默认返回空对象
    }

    // 更新调试日志状态
    updateDebugLogging() {
        const isDebug = this.debugLogging.checked;
        if (isDebug) {
            this.addLog('调试日志已启用', 'info');
        }
    }

    // 更新日志下载按钮显示
    updateLogDownloadButton() {
        const enabled = this.enableLogDownload.checked;
        if (enabled) {
            this.downloadLogBtn.style.display = 'block';
            this.addLog('日志下载功能已启用', 'info');
        } else {
            this.downloadLogBtn.style.display = 'none';
        }
    }

    // 下载日志文件
    downloadLogFile() {
        const logText = this.allLogs.map(log => `[${log.time}] ${log.message}`).join('\n');
        const blob = new Blob([logText], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `multithread-downloader-log-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.txt`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        
        this.addLog('日志文件已下载', 'success');
    }

    // 增强的addLog方法，记录到allLogs并支持调试日志
    addLog(message, type = 'info') {
        const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const logEntry = { time, message, type };
        
        // 保存到所有日志
        this.allLogs.push(logEntry);
        
        // 创建UI日志条目
        const logElem = document.createElement('div');
        logElem.className = `log-entry ${type}`;
        
        // 如果是调试日志且调试模式未开启，则不显示在UI中
        const isDebug = this.debugLogging.checked;
        if (type === 'debug' && !isDebug) {
            return; // 不显示调试日志
        }
        
        logElem.innerHTML = `
            <span class="log-time">[${time}]</span>
            <span class="log-message">${message}</span>
        `;
        
        // 如果是调试日志，添加特殊样式
        if (type === 'debug') {
            logElem.classList.add('debug-log');
        }
        
        this.logContainer.appendChild(logElem);
        this.logContainer.scrollTop = this.logContainer.scrollHeight;
    }

    // 发送带有自定义请求头的请求
    async makeRequest(url, options = {}) {
        const headers = this.getCurrentHeaders();
        
        // 合并请求头
        const requestOptions = {
            ...options,
            headers: {
                ...headers,
                ...options.headers
            }
        };
        
        // 添加调试日志
        if (this.debugLogging.checked) {
            this.addLog(`发送请求: ${url}`, 'debug');
            this.addLog(`请求方法: ${requestOptions.method || 'GET'}`, 'debug');
            this.addLog(`请求头: ${JSON.stringify(requestOptions.headers, null, 2)}`, 'debug');
        }
        
        const response = await fetch(url, requestOptions);
        
        // 记录响应信息
        if (this.debugLogging.checked) {
            this.addLog(`响应状态: ${response.status} ${response.statusText}`, 'debug');
            this.addLog(`响应头: ${JSON.stringify(Object.fromEntries(response.headers.entries()), null, 2)}`, 'debug');
        }
        
        return response;
    }
}

// 初始化应用
document.addEventListener('DOMContentLoaded', () => {
    const downloader = new MultiThreadDownloader();
    
    // 添加初始日志
    downloader.addLog('多线程下载器已就绪', 'info');
    downloader.addLog('请输入URL并设置线程数，然后点击"开始多线程下载"', 'info');
});
