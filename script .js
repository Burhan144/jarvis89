class JarvisAssistant {
    constructor() {
        this.recognition = null;
        this.synthesis = window.speechSynthesis;
        this.isListening = false;
        this.isSpeaking = false;
        this.conversationHistory = [];
        this.voices = [];
        this.settings = {
            voiceSpeed: 1,
            voicePitch: 1,
            selectedVoice: null,
            language: 'en-US',
            continuousListen: false,
            darkMode: true,
            animations: true
        };
        
        this.init();
    }
    
    init() {
        this.initSpeechRecognition();
        this.initEventListeners();
        this.loadVoices();
        this.initVisualizer();
        this.loadSettings();
    }
    
    initSpeechRecognition() {
        if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            
            this.recognition.continuous = true;
            this.recognition.interimResults = true;
            this.recognition.lang = this.settings.language;
            
            this.recognition.onstart = () => this.onRecognitionStart();
            this.recognition.onend = () => this.onRecognitionEnd();
            this.recognition.onresult = (event) => this.onRecognitionResult(event);
            this.recognition.onerror = (event) => this.onRecognitionError(event);
        } else {
            this.showError('Speech recognition not supported in this browser');
        }
    }
    
    initEventListeners() {
        document.getElementById('startBtn').addEventListener('click', () => this.startListening());
        document.getElementById('stopBtn').addEventListener('click', () => this.stopListening());
        document.getElementById('settingsBtn').addEventListener('click', () => this.openSettings());
        document.getElementById('closeModal').addEventListener('click', () => this.closeSettings());
        
        // Quick action buttons
        document.querySelectorAll('.action-chip').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const action = e.target.dataset.action;
                this.handleQuickAction(action);
            });
        });
        
        // Settings changes
        document.getElementById('voiceSpeed').addEventListener('input', (e) => {
            this.settings.voiceSpeed = parseFloat(e.target.value);
        });
        
        document.getElementById('voicePitch').addEventListener('input', (e) => {
            this.settings.voicePitch = parseFloat(e.target.value);
        });
        
        document.getElementById('voiceSelect').addEventListener('change', (e) => {
            this.settings.selectedVoice = e.target.value;
        });
        
        document.getElementById('languageSelect').addEventListener('change', (e) => {
            this.settings.language = e.target.value;
            if (this.recognition) {
                this.recognition.lang = this.settings.language;
            }
        });
        
        document.getElementById('continuousListen').addEventListener('change', (e) => {
            this.settings.continuousListen = e.target.checked;
        });
        
        document.getElementById('darkMode').addEventListener('change', (e) => {
            this.settings.darkMode = e.target.checked;
            this.toggleDarkMode(e.target.checked);
        });
        
        document.getElementById('animations').addEventListener('change', (e) => {
            this.settings.animations = e.target.checked;
            this.toggleAnimations(e.target.checked);
        });
        
        // Click on circle to toggle listening
        document.querySelector('.circle').addEventListener('click', () => {
            if (this.isListening) {
                this.stopListening();
            } else {
                this.startListening();
            }
        });
    }
    
    initVisualizer() {
        const canvas = document.getElementById('audioVisualizer');
        const ctx = canvas.getContext('2d');
        
        // Create audio context for visualizer
        try {
            window.AudioContext = window.AudioContext || window.webkitAudioContext;
            this.audioContext = new AudioContext();
            this.analyser = this.audioContext.createAnalyser();
            this.analyser.fftSize = 256;
            
            const bufferLength = this.analyser.frequencyBinCount;
            const dataArray = new Uint8Array(bufferLength);
            
            const draw = () => {
                requestAnimationFrame(draw);
                
                if (this.isListening && this.audioContext.state === 'running') {
                    this.analyser.getByteFrequencyData(dataArray);
                    
                    ctx.fillStyle = 'rgba(26, 31, 47, 0.2)';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    
                    const barWidth = (canvas.width / bufferLength) * 2.5;
                    let x = 0;
                    
                    for (let i = 0; i < bufferLength; i++) {
                        const barHeight = dataArray[i] / 2;
                        
                        const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
                        gradient.addColorStop(0, '#00a8ff');
                        gradient.addColorStop(1, '#9c88ff');
                        
                        ctx.fillStyle = gradient;
                        ctx.fillRect(x, canvas.height - barHeight, barWidth, barHeight);
                        
                        x += barWidth + 1;
                    }
                } else {
                    // Draw idle pattern
                    ctx.fillStyle = 'rgba(26, 31, 47, 0.2)';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    
                    ctx.fillStyle = '#00a8ff';
                    for (let i = 0; i < canvas.width; i += 10) {
                        const height = 20 + Math.sin(Date.now() / 200 + i) * 10;
                        ctx.fillRect(i, canvas.height / 2 - height / 2, 3, height);
                    }
                }
            };
            
            draw();
        } catch (e) {
            console.log('Audio context not supported:', e);
        }
    }
    
    loadVoices() {
        this.voices = this.synthesis.getVoices();
        
        if (this.voices.length === 0) {
            this.synthesis.addEventListener('voiceschanged', () => {
                this.voices = this.synthesis.getVoices();
                this.populateVoiceSelect();
            });
        } else {
            this.populateVoiceSelect();
        }
    }
    
    populateVoiceSelect() {
        const voiceSelect = document.getElementById('voiceSelect');
        voiceSelect.innerHTML = '';
        
        this.voices.forEach(voice => {
            const option = document.createElement('option');
            option.value = voice.name;
            option.textContent = `${voice.name} (${voice.lang})`;
            voiceSelect.appendChild(option);
        });
    }
    
    startListening() {
        if (this.recognition && !this.isListening) {
            try {
                this.recognition.start();
                this.isListening = true;
                
                // Update UI
                document.getElementById('startBtn').disabled = true;
                document.getElementById('stopBtn').disabled = false;
                document.querySelector('.circle').classList.add('listening');
                document.querySelector('.status-indicator').classList.add('listening');
                document.getElementById('status').textContent = 'Listening...';
                
                this.addToHistory('System', 'Started listening...');
            } catch (e) {
                console.error('Recognition error:', e);
            }
        }
    }
    
    stopListening() {
        if (this.recognition && this.isListening) {
            this.recognition.stop();
            this.isListening = false;
            
            // Update UI
            document.getElementById('startBtn').disabled = false;
            document.getElementById('stopBtn').disabled = true;
            document.querySelector('.circle').classList.remove('listening');
            document.querySelector('.status-indicator').classList.remove('listening');
            document.getElementById('status').textContent = 'System Ready';
        }
    }
    
    onRecognitionStart() {
        console.log('Recognition started');
    }
    
    onRecognitionEnd() {
        if (this.settings.continuousListen && this.isListening) {
            // Restart listening if continuous mode is enabled
            setTimeout(() => this.startListening(), 100);
        } else {
            this.isListening = false;
            document.getElementById('startBtn').disabled = false;
            document.getElementById('stopBtn').disabled = true;
            document.querySelector('.circle').classList.remove('listening');
            document.querySelector('.status-indicator').classList.remove('listening');
            document.getElementById('status').textContent = 'System Ready';
        }
    }
    
    onRecognitionResult(event) {
        let finalTranscript = '';
        let interimTranscript = '';
        
        for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            
            if (event.results[i].isFinal) {
                finalTranscript += transcript;
            } else {
                interimTranscript += transcript;
            }
        }
        
        // Update UI with interim results
        if (interimTranscript) {
            document.getElementById('userTranscript').textContent = interimTranscript + '...';
        }
        
        // Process final transcript
        if (finalTranscript) {
            document.getElementById('userTranscript').textContent = finalTranscript;
            this.processCommand(finalTranscript.trim().toLowerCase());
            this.addToHistory('User', finalTranscript);
        }
    }
    
    onRecognitionError(event) {
        console.error('Recognition error:', event.error);
        this.showError(`Error: ${event.error}`);
        this.stopListening();
    }
    
    processCommand(command) {
        console.log('Processing command:', command);
        
        // Basic command processing
        let response = '';
        
        if (command.includes('hello') || command.includes('hi')) {
            response = this.getGreeting();
        } else if (command.includes('time')) {
            response = this.getTime();
        } else if (command.includes('date')) {
            response = this.getDate();
        } else if (command.includes('weather')) {
            response = this.getWeather();
        } else if (command.includes('joke')) {
            response = this.getJoke();
        } else if (command.includes('news')) {
            response = this.getNews();
        } else if (command.includes('who are you')) {
            response = "I am JARVIS, your personal AI assistant. How can I help you today?";
        } else if (command.includes('thank')) {
            response = "You're welcome! Is there anything else I can help you with?";
        } else if (command.includes('goodbye') || command.includes('bye')) {
            response = "Goodbye! Have a great day!";
        } else {
            response = this.getAIResponse(command);
        }
        
        this.speak(response);
    }
    
    speak(text) {
        if (this.synthesis.speaking) {
            this.synthesis.cancel();
        }
        
        const utterance = new SpeechSynthesisUtterance(text);
        
        // Apply settings
        utterance.rate = this.settings.voiceSpeed;
        utterance.pitch = this.settings.voicePitch;
        
        // Set voice
        if (this.settings.selectedVoice) {
            const voice = this.voices.find(v => v.name === this.settings.selectedVoice);
            if (voice) utterance.voice = voice;
        }
        
        utterance.onstart = () => {
            this.isSpeaking = true;
            document.getElementById('status').textContent = 'Speaking...';
            document.getElementById('jarvisResponse').textContent = text;
        };
        
        utterance.onend = () => {
            this.isSpeaking = false;
            document.getElementById('status').textContent = this.isListening ? 'Listening...' : 'System Ready';
            this.addToHistory('JARVIS', text);
        };
        
        this.synthesis.speak(utterance);
    }
    
    // Helper methods for responses
    getGreeting() {
        const hour = new Date().getHours();
        let greeting = '';
        
        if (hour < 12) greeting = 'Good morning';
        else if (hour < 18) greeting = 'Good afternoon';
        else greeting = 'Good evening';
        
        return `${greeting}! How can I assist you today?`;
    }
    
    getTime() {
        const now = new Date();
        return `The current time is ${now.toLocaleTimeString()}`;
    }
    
    getDate() {
        const now = new Date();
        return `Today is ${now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`;
    }
    
    getWeather() {
        // Simulate weather response (in real app, would call weather API)
        return "I'm sorry, I don't have access to weather data at the moment. Please check your weather app for accurate information.";
    }
    
    getJoke() {
        const jokes = [
            "Why don't scientists trust atoms? Because they make up everything!",
            "Why did the scarecrow win an award? Because he was outstanding in his field!",
            "Why don't eggs tell jokes? They'd crack each other up!",
            "What do you call a fake noodle? An impasta!",
            "Why did the math book look so sad? Because it had too many problems!"
        ];
        
        return jokes[Math.floor(Math.random() * jokes.length)];
    }
    
    getNews() {
        return "I'm sorry, I don't have access to live news at the moment. Please check your preferred news source for the latest updates.";
    }
    
    getAIResponse(command) {
        // Simple rule-based responses (in production, would use an AI API)
        const responses = [
            `I understand you said: "${command}". How can I help you with that?`,
            `That's interesting. Could you tell me more about "${command}"?`,
            `I'm not sure I understand. Can you please rephrase that?`,
            `Processing your request about "${command}". One moment please.`
        ];
        
        return responses[Math.floor(Math.random() * responses.length)];
    }
    
    handleQuickAction(action) {
        switch(action) {
            case 'time':
                this.speak(this.getTime());
                break;
            case 'date':
                this.speak(this.getDate());
                break;
            case 'weather':
                this.speak(this.getWeather());
                break;
            case 'joke':
                this.speak(this.getJoke());
                break;
            case 'news':
                this.speak(this.getNews());
                break;
        }
        
        document.getElementById('userTranscript').textContent = action;
    }
    
    addToHistory(speaker, message) {
        this.conversationHistory.push({ speaker, message, timestamp: new Date() });
        
        // Update history display
        const historyList = document.getElementById('historyList');
        const historyItem = document.createElement('div');
        historyItem.className = 'history-item';
        historyItem.innerHTML = `
            <strong>${speaker}:</strong> ${message}
            <small style="float: right; color: #666;">${new Date().toLocaleTimeString()}</small>
        `;
        
        historyList.appendChild(historyItem);
        historyList.scrollTop = historyList.scrollHeight;
        
        // Keep only last 50 messages
        if (this.conversationHistory.length > 50) {
            this.conversationHistory.shift();
            historyList.removeChild(historyList.firstChild);
        }
    }
    
    openSettings() {
        document.getElementById('settingsModal').style.display = 'flex';
    }
    
    closeSettings() {
        document.getElementById('settingsModal').style.display = 'none';
        this.saveSettings();
    }
    
    loadSettings() {
        const saved = localStorage.getItem('jarvisSettings');
        if (saved) {
            this.settings = JSON.parse(saved);
            
            // Apply settings to UI
            document.getElementById('voiceSpeed').value = this.settings.voiceSpeed;
            document.getElementById('voicePitch').value = this.settings.voicePitch;
            document.getElementById('continuousListen').checked = this.settings.continuousListen;
            document.getElementById('darkMode').checked = this.settings.darkMode;
            document.getElementById('animations').checked = this.settings.animations;
            document.getElementById('languageSelect').value = this.settings.language;
        }
    }
    
    saveSettings() {
        localStorage.setItem('jarvisSettings', JSON.stringify(this.settings));
    }
    
    toggleDarkMode(enabled) {
        if (enabled) {
            document.documentElement.style.setProperty('--background-dark', '#0a0e1a');
            document.documentElement.style.setProperty('--background-light', '#1a1f2f');
        } else {
            document.documentElement.style.setProperty('--background-dark', '#f0f0f0');
            document.documentElement.style.setProperty('--background-light', '#ffffff');
            document.documentElement.style.setProperty('--text-primary', '#333333');
            document.documentElement.style.setProperty('--text-secondary', '#666666');
        }
    }
    
    toggleAnimations(enabled) {
        // Toggle CSS animations
        const style = document.createElement('style');
        if (!enabled) {
            style.textContent = `
                * {
                    animation: none !important;
                    transition: none !important;
                }
            `;
            document.head.appendChild(style);
        } else {
            const existing = document.querySelector('style[data-animation-control]');
            if (existing) existing.remove();
        }
    }
    
    showError(message) {
        document.getElementById('jarvisResponse').textContent = `Error: ${message}`;
        console.error(message);
    }
}

// Initialize the assistant when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.jarvis = new JarvisAssistant();
});