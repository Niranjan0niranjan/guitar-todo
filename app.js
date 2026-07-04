// Global State Manager
const AppState = {
  activeWeek: 0, // 0-indexed index of active week (Week 1 is index 0)
  sprintMode: false, // true = weeks 1-12, false = weeks 1-26
  progress: {
    checkedTasks: {}, // keys: "week_W_type_idx", value: true/false
    completedWeeks: {}, // keys: week index (0-25), value: true/false
  },
  logs: [], // Array of practice logs
  streak: 0,
  
  // Save to LocalStorage and local workspace file
  save() {
    localStorage.setItem('acousticflow_active_week', this.activeWeek);
    localStorage.setItem('acousticflow_sprint_mode', this.sprintMode);
    localStorage.setItem('acousticflow_progress', JSON.stringify(this.progress));
    localStorage.setItem('acousticflow_logs', JSON.stringify(this.logs));
    this.calculateStreak();
    localStorage.setItem('acousticflow_streak', this.streak);

    // Auto-save to workspace file via API
    const payload = {
      activeWeek: this.activeWeek,
      sprintMode: this.sprintMode,
      progress: this.progress,
      logs: this.logs
    };

    fetch('/api/save', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })
    .then(res => res.json())
    .then(data => {
      if (data.status === 'success') {
        console.log("Successfully auto-saved to project file: " + data.file);
      } else {
        console.error("Auto-save server error:", data.message);
      }
    })
    .catch(err => {
      console.warn("Unable to auto-save to project workspace. Server may not be running.", err);
    });
  },

  // Load from LocalStorage and fallback to server file if browser is empty
  load(callback) {
    const savedActiveWeek = localStorage.getItem('acousticflow_active_week');
    if (savedActiveWeek !== null) this.activeWeek = parseInt(savedActiveWeek, 10);
    
    const savedSprintMode = localStorage.getItem('acousticflow_sprint_mode');
    if (savedSprintMode !== null) this.sprintMode = savedSprintMode === 'true';
    
    const savedProgress = localStorage.getItem('acousticflow_progress');
    if (savedProgress) this.progress = JSON.parse(savedProgress);
    
    const savedLogs = localStorage.getItem('acousticflow_logs');
    if (savedLogs) this.logs = JSON.parse(savedLogs);
    
    this.calculateStreak();

    // Check if the browser storage is completely empty/fresh
    const isBrowserEmpty = (savedActiveWeek === null && !savedProgress && (!savedLogs || JSON.parse(savedLogs).length === 0));

    // Try to load from server file
    fetch('/api/load')
      .then(res => res.json())
      .then(serverData => {
        if (serverData && serverData.progress) {
          // If browser localStorage is empty, restore from the workspace server save file
          if (isBrowserEmpty) {
            if (serverData.activeWeek !== undefined) this.activeWeek = parseInt(serverData.activeWeek, 10);
            if (serverData.sprintMode !== undefined) this.sprintMode = !!serverData.sprintMode;
            if (serverData.progress !== undefined) this.progress = serverData.progress;
            if (serverData.logs !== undefined) this.logs = serverData.logs;
            this.calculateStreak();
            
            // Sync to localStorage
            localStorage.setItem('acousticflow_active_week', this.activeWeek);
            localStorage.setItem('acousticflow_sprint_mode', this.sprintMode);
            localStorage.setItem('acousticflow_progress', JSON.stringify(this.progress));
            localStorage.setItem('acousticflow_logs', JSON.stringify(this.logs));
            localStorage.setItem('acousticflow_streak', this.streak);
            
            console.log("Automatically restored state from local workspace file guitar_tracker_data.json.");
            if (callback) callback();
          }
        }
      })
      .catch(err => {
        console.warn("Could not query server save file. LocalStorage will be used.", err);
      });
  },

  // Calculate practice streak
  calculateStreak() {
    if (this.logs.length === 0) {
      this.streak = 0;
      return;
    }
    
    // Extract unique dates in YYYY-MM-DD format
    const dates = [...new Set(this.logs.map(log => {
      const d = new Date(log.date);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }))].sort((a, b) => new Date(b) - new Date(a)); // Descending order (newest first)
    
    if (dates.length === 0) {
      this.streak = 0;
      return;
    }

    const todayStr = getLocalDateString(new Date());
    const yesterdayStr = getLocalDateString(new Date(Date.now() - 86400000));
    
    // Check if user practiced today or yesterday to maintain the streak
    if (dates[0] !== todayStr && dates[0] !== yesterdayStr) {
      this.streak = 0;
      return;
    }
    
    let currentStreak = 1;
    for (let i = 0; i < dates.length - 1; i++) {
      const current = new Date(dates[i]);
      const next = new Date(dates[i + 1]);
      const diffTime = Math.abs(current - next);
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays === 1) {
        currentStreak++;
      } else if (diffDays > 1) {
        break; // Streak broken
      }
    }
    this.streak = currentStreak;
  }
};

// Helper: Get local date string in YYYY-MM-DD
function getLocalDateString(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// --- Chord Library Database ---
const CHORD_LIBRARY = {
  'Am': {
    muted: [0], // String 6 (Low E) is muted
    open: [1, 5], // Strings 1 (High E), 5 (A) are open
    fingers: [
      { string: 2, fret: 1, label: '1' }, // Index finger on B string, 1st fret
      { string: 3, fret: 2, label: '3' }, // Ring finger on G string, 2nd fret
      { string: 4, fret: 2, label: '2' }, // Middle finger on D string, 2nd fret
    ]
  },
  'C': {
    muted: [0],
    open: [1, 3, 5],
    fingers: [
      { string: 2, fret: 1, label: '1' },
      { string: 4, fret: 2, label: '2' },
      { string: 5, fret: 3, label: '3' },
    ]
  },
  'G': {
    muted: [],
    open: [2, 3, 4],
    fingers: [
      { string: 1, fret: 3, label: '4' },
      { string: 5, fret: 2, label: '1' },
      { string: 6, fret: 3, label: '2' },
      { string: 2, fret: 3, label: '3' } // Pinky/Ring variations
    ]
  },
  'F': {
    muted: [],
    open: [],
    fingers: [
      // Barre on Fret 1
      { string: 1, fret: 1, label: '1' },
      { string: 2, fret: 1, label: '1' },
      { string: 3, fret: 2, label: '2' },
      { string: 4, fret: 3, label: '4' },
      { string: 5, fret: 3, label: '3' },
      { string: 6, fret: 1, label: '1' },
    ]
  },
  'D': {
    muted: [0, 1], // Low E and A muted
    open: [3], // D open
    fingers: [
      { string: 1, fret: 2, label: '2' },
      { string: 2, fret: 3, label: '3' },
      { string: 3, fret: 2, label: '1' },
    ]
  },
  'Em': {
    muted: [],
    open: [1, 2, 3, 6],
    fingers: [
      { string: 4, fret: 2, label: '3' },
      { string: 5, fret: 2, label: '2' },
    ]
  },
  'A': {
    muted: [0],
    open: [1, 5],
    fingers: [
      { string: 4, fret: 2, label: '1' },
      { string: 3, fret: 2, label: '2' },
      { string: 2, fret: 2, label: '3' },
    ]
  },
  'E': {
    muted: [],
    open: [1, 2, 6],
    fingers: [
      { string: 3, fret: 1, label: '1' },
      { string: 5, fret: 2, label: '2' },
      { string: 4, fret: 2, label: '3' },
    ]
  },
  'Dm': {
    muted: [0, 1],
    open: [3],
    fingers: [
      { string: 1, fret: 1, label: '1' },
      { string: 3, fret: 2, label: '2' },
      { string: 2, fret: 3, label: '3' },
    ]
  },
  'Bm': {
    muted: [0],
    open: [],
    fingers: [
      { string: 1, fret: 2, label: '1' },
      { string: 5, fret: 2, label: '1' },
      { string: 2, fret: 3, label: '2' },
      { string: 4, fret: 4, label: '3' },
      { string: 3, fret: 4, label: '4' },
    ]
  },
  'C7': {
    muted: [0],
    open: [1, 3],
    fingers: [
      { string: 2, fret: 1, label: '1' },
      { string: 4, fret: 2, label: '2' },
      { string: 5, fret: 3, label: '3' },
      { string: 3, fret: 3, label: '4' },
    ]
  },
  'G7': {
    muted: [],
    open: [2, 3, 4],
    fingers: [
      { string: 1, fret: 1, label: '1' },
      { string: 5, fret: 2, label: '2' },
      { string: 6, fret: 3, label: '3' },
    ]
  }
};

// --- Web Audio Metronome ---
class Metronome {
  constructor() {
    this.audioContext = null;
    this.isPlaying = false;
    this.bpm = 70;
    this.isMuted = false;
    this.nextNoteTime = 0.0; // When the next note is due
    this.currentBeat = 0;
    this.beatsPerBar = 4;
    this.lookahead = 25.0; // How frequently to call scheduler (in ms)
    this.scheduleAheadTime = 0.1; // How far ahead to schedule audio (in s)
    this.timerId = null;
    
    // Tap tempo helpers
    this.tapTimes = [];
  }

  initAudio() {
    if (!this.audioContext) {
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
  }

  startStop() {
    this.initAudio();
    
    if (this.isPlaying) {
      this.stop();
    } else {
      this.isPlaying = true;
      this.currentBeat = 0;
      this.nextNoteTime = this.audioContext.currentTime + 0.05;
      this.scheduler();
      document.getElementById('btn-play-metronome').innerHTML = '<i class="fa-solid fa-pause"></i> Stop Click';
      document.getElementById('btn-play-metronome').classList.replace('btn-primary', 'btn-secondary');
    }
  }

  stop() {
    this.isPlaying = false;
    clearTimeout(this.timerId);
    document.getElementById('btn-play-metronome').innerHTML = '<i class="fa-solid fa-play"></i> Start Click';
    document.getElementById('btn-play-metronome').classList.replace('btn-secondary', 'btn-primary');
    document.getElementById('metronome-flash').classList.remove('flash');
  }

  scheduler() {
    while (this.nextNoteTime < this.audioContext.currentTime + this.scheduleAheadTime) {
      this.scheduleNote(this.currentBeat, this.nextNoteTime);
      this.nextNote();
    }
    this.timerId = setTimeout(() => this.scheduler(), this.lookahead);
  }

  nextNote() {
    const secondsPerBeat = 60.0 / this.bpm;
    this.nextNoteTime += secondsPerBeat;
    this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
  }

  scheduleNote(beatNumber, time) {
    if (this.isMuted) {
      // Trigger visual flash only
      this.triggerVisualFlash(time);
      return;
    }
    
    const osc = this.audioContext.createOscillator();
    const gainNode = this.audioContext.createGain();
    
    osc.connect(gainNode);
    gainNode.connect(this.audioContext.destination);
    
    // Downbeat has a higher pitch
    if (beatNumber === 0) {
      osc.frequency.value = 1000.0; // Hz
    } else {
      osc.frequency.value = 600.0; // Hz
    }
    
    gainNode.gain.setValueAtTime(0.3, time);
    gainNode.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    
    osc.start(time);
    osc.stop(time + 0.1);
    
    this.triggerVisualFlash(time);
  }

  triggerVisualFlash(time) {
    const delay = (time - this.audioContext.currentTime) * 1000;
    setTimeout(() => {
      const flashEl = document.getElementById('metronome-flash');
      if (flashEl && this.isPlaying) {
        flashEl.classList.add('flash');
        setTimeout(() => flashEl.classList.remove('flash'), 50);
      }
    }, Math.max(0, delay));
  }

  tapTempo() {
    const now = Date.now();
    this.tapTimes.push(now);
    
    // Keep only last 4 taps
    if (this.tapTimes.length > 4) {
      this.tapTimes.shift();
    }
    
    if (this.tapTimes.length > 1) {
      let totalDiff = 0;
      for (let i = 1; i < this.tapTimes.length; i++) {
        totalDiff += (this.tapTimes[i] - this.tapTimes[i-1]);
      }
      const avgDiff = totalDiff / (this.tapTimes.length - 1);
      const calculatedBpm = Math.round(60000 / avgDiff);
      
      if (calculatedBpm >= 40 && calculatedBpm <= 220) {
        this.setBpm(calculatedBpm);
      }
    }
  }

  setBpm(value) {
    this.bpm = Math.max(40, Math.min(220, value));
    document.getElementById('bpm-val').innerText = this.bpm;
    document.getElementById('bpm-range').value = this.bpm;
    
    // If the active logger input is visible, update it too
    const logBpmInput = document.getElementById('log-bpm');
    if (logBpmInput) logBpmInput.value = this.bpm;
  }
}

const metronomeInstance = new Metronome();

// --- Practice Timer ---
class PracticeTimer {
  constructor() {
    this.timeLeft = 300; // default 5 minutes
    this.totalTime = 300;
    this.intervalId = null;
    this.isRunning = false;
  }

  setDuration(seconds) {
    this.totalTime = seconds;
    this.timeLeft = seconds;
    this.updateDisplay();
  }

  startPause() {
    if (this.isRunning) {
      this.pause();
    } else {
      this.isRunning = true;
      document.getElementById('btn-timer-start').innerHTML = '<i class="fa-solid fa-pause"></i> Pause';
      document.getElementById('btn-timer-start').classList.replace('btn-primary', 'btn-secondary');
      
      this.intervalId = setInterval(() => {
        this.timeLeft--;
        this.updateDisplay();
        
        if (this.timeLeft <= 0) {
          this.complete();
        }
      }, 1000);
    }
  }

  pause() {
    this.isRunning = false;
    clearInterval(this.intervalId);
    document.getElementById('btn-timer-start').innerHTML = '<i class="fa-solid fa-play"></i> Resume';
    document.getElementById('btn-timer-start').classList.replace('btn-secondary', 'btn-primary');
  }

  reset() {
    this.pause();
    this.timeLeft = this.totalTime;
    this.updateDisplay();
    document.getElementById('btn-timer-start').innerHTML = '<i class="fa-solid fa-play"></i> Start Timer';
  }

  updateDisplay() {
    const minutes = Math.floor(this.timeLeft / 60);
    const seconds = this.timeLeft % 60;
    document.getElementById('timer-display').innerText = 
      `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    
    // Animate Ring
    const ring = document.getElementById('timer-ring-fill');
    const circumference = 2 * Math.PI * 72; // r=72
    const offset = circumference - (this.timeLeft / this.totalTime) * circumference;
    ring.style.strokeDashoffset = offset;
  }

  complete() {
    this.pause();
    document.getElementById('btn-timer-start').innerHTML = '<i class="fa-solid fa-play"></i> Start Timer';
    
    // Play Bell Sound
    const bell = document.getElementById('timer-bell');
    if (bell) {
      bell.currentTime = 0;
      bell.play().catch(err => console.log("Audio play failed: ", err));
    }
    
    alert("Practice session completed! Great job. Don't forget to log your session.");
  }
}

const timerInstance = new PracticeTimer();

// --- Pattern Picker Simulator ---
class PatternSimulator {
  constructor() {
    this.isPlaying = false;
    this.sequence = [];
    this.stringSequence = []; // high strings to low: E_high, B, G, D, A, E_low
    this.currentStep = 0;
    this.timerId = null;
  }

  setPattern(patternType) {
    this.stop();
    if (patternType === 'A') {
      // Pattern A: p-i-m-a (Thumb on low bass, then index G, middle B, ring high E)
      this.sequence = ['p', 'i', 'm', 'a'];
      this.stringSequence = ['D', 'G', 'B', 'E_high']; // using D as bass root
      document.getElementById('pattern-sequence-legend').innerHTML = 'Sequence: <strong>Thumb (p)</strong> on D &rarr; <strong>Index (i)</strong> on G &rarr; <strong>Middle (m)</strong> on B &rarr; <strong>Ring (a)</strong> on E (high)';
    } else if (patternType === 'B') {
      // Pattern B: p(bass1)-i-p(bass2)-m (alternating thumb)
      this.sequence = ['p', 'i', 'p', 'm'];
      this.stringSequence = ['E_low', 'G', 'D', 'B']; // Alternating bass between E_low and D
      document.getElementById('pattern-sequence-legend').innerHTML = 'Sequence: <strong>Thumb (p)</strong> on Low E &rarr; <strong>Index (i)</strong> on G &rarr; <strong>Thumb (p)</strong> on D &rarr; <strong>Middle (m)</strong> on B';
    } else if (patternType === 'C') {
      // Pattern C: p+a simultaneously, then i, m
      this.sequence = ['p+a', 'i', 'm'];
      this.stringSequence = [['E_low', 'E_high'], 'G', 'B'];
      document.getElementById('pattern-sequence-legend').innerHTML = 'Sequence: <strong>Pinch (p+a)</strong> on Low E + High E &rarr; <strong>Index (i)</strong> on G &rarr; <strong>Middle (m)</strong> on B';
    }
  }

  playSimulate() {
    if (this.isPlaying) {
      this.stop();
      return;
    }
    
    this.isPlaying = true;
    this.currentStep = 0;
    document.getElementById('btn-play-pattern').innerHTML = '<i class="fa-solid fa-stop"></i> Stop Simulation';
    document.getElementById('btn-play-pattern').classList.replace('btn-primary', 'btn-secondary');
    
    this.runStep();
  }

  runStep() {
    if (!this.isPlaying) return;
    
    // Clear previous pulses
    document.querySelectorAll('.pulse-node').forEach(node => node.classList.remove('active'));
    
    const currentStrings = this.stringSequence[this.currentStep];
    
    if (Array.isArray(currentStrings)) {
      // Pinch pattern (multiple strings simultaneously)
      currentStrings.forEach(str => {
        const node = this.getPulseNodeByString(str);
        if (node) {
          node.classList.add('active');
        }
      });
    } else {
      const node = this.getPulseNodeByString(currentStrings);
      if (node) {
        node.classList.add('active');
      }
    }
    
    this.currentStep = (this.currentStep + 1) % this.sequence.length;
    this.timerId = setTimeout(() => this.runStep(), 400); // 400ms per note
  }

  getPulseNodeByString(stringName) {
    if (stringName === 'E_high') return document.getElementById('node-e-high');
    if (stringName === 'B') return document.getElementById('node-b');
    if (stringName === 'G') return document.getElementById('node-g');
    if (stringName === 'D') return document.getElementById('node-d');
    if (stringName === 'A') return document.getElementById('node-a');
    if (stringName === 'E_low') return document.getElementById('node-e-low');
    return null;
  }

  stop() {
    this.isPlaying = false;
    clearTimeout(this.timerId);
    document.querySelectorAll('.pulse-node').forEach(node => node.classList.remove('active'));
    document.getElementById('btn-play-pattern').innerHTML = '<i class="fa-solid fa-play"></i> Simulate Picking Pattern';
    document.getElementById('btn-play-pattern').classList.replace('btn-secondary', 'btn-primary');
  }
}

const patternSimInstance = new PatternSimulator();

// --- Chord Generator ---
function renderChordDiagram(chordName) {
  const target = document.getElementById('chord-diagram-display');
  if (!target) return;
  
  const chord = CHORD_LIBRARY[chordName];
  if (!chord) {
    target.innerHTML = `<p class="text-secondary">Chord diagram not found.</p>`;
    return;
  }
  
  // Create SVG string representation
  // 6 strings, 5 frets
  let svg = `<svg class="chord-svg" viewBox="0 0 100 130">`;
  
  // Nut line
  svg += `<line class="nut-line" x1="15" y1="18" x2="85" y2="18" />`;
  
  // Frets lines (Fret 1 to 5)
  for (let f = 1; f <= 5; f++) {
    const y = 18 + f * 20;
    svg += `<line class="fret-line" x1="15" y1="${y}" x2="85" y2="${y}" />`;
  }
  
  // Strings lines (1 to 6, left to right: Low E to High E)
  // 6 strings: String 6 (x=15), String 5 (x=29), String 4 (x=43), String 3 (x=57), String 2 (x=71), String 1 (x=85)
  const getStringX = (s) => {
    // s is 1-indexed string number from high to low: 1=High E, 6=Low E
    // Visual layout: Low E (6) on the left, High E (1) on the right
    return 15 + (6 - s) * 14;
  };
  
  for (let s = 1; s <= 6; s++) {
    const x = getStringX(s);
    svg += `<line class="string-line" x1="${x}" y1="18" x2="${x}" y2="118" />`;
  }
  
  // Add muting/open symbols above nut
  // chord.muted is array of 0-indexed string numbers where 0=Low E (6), 1=A (5), etc.
  // We match chord library mapping: s index: 1-indexed, s=1 (High E), s=6 (Low E)
  // Wait, chord data representation is:
  // Am: muted: [0], open: [1, 5] (where 0 means string 6, 1 means string 1, 5 means string 5)
  // Let's standardise: 6=Low E, 5=A, 4=D, 3=G, 2=B, 1=High E
  // Let's draw:
  // Muted: Draw red 'X'
  // Open: Draw green 'O'
  
  // Draw open symbols
  if (chord.open) {
    chord.open.forEach(s => {
      const x = getStringX(s);
      svg += `<circle class="chord-open" cx="${x}" cy="8" r="3" />`;
    });
  }
  
  // Draw muted symbols
  // Low E is s=6. Let's trace muted values:
  // Am: muted [0] represents s=6. Let's make it easy: mapping is:
  // 0 -> s=6, 1 -> s=5, 2 -> s=4, 3 -> s=3, 4 -> s=2, 5 -> s=1.
  // Actually, we can check muted indices directly:
  if (chord.muted) {
    chord.muted.forEach(idx => {
      const s = 6 - idx; // 6 - 0 = 6
      const x = getStringX(s);
      svg += `<path class="chord-mute" d="M${x-3},5 L${x+3},11 M${x+3},5 L${x-3},11" />`;
    });
  }
  
  // Draw fingers (dots on the frets)
  if (chord.fingers) {
    chord.fingers.forEach(f => {
      // f.string is 1-indexed (1=High E, 6=Low E)
      // f.fret is 1-indexed fret number
      const x = getStringX(f.string);
      const y = 18 + (f.fret * 20) - 10; // Center in the fret space
      
      svg += `<circle class="finger-dot" cx="${x}" cy="${y}" r="6" />`;
      svg += `<text class="finger-text" x="${x}" y="${y}">${f.label}</text>`;
    });
  }
  
  svg += `</svg>`;
  
  // Display chord name and simple visual explanation
  let infoHtml = `
    <div class="text-center">
      ${svg}
      <h3 class="mt-4">${chordName} Chord</h3>
      <p class="text-secondary text-sm mt-2">
        ${chord.muted.includes(0) ? "Mute Low E string. " : ""}
        ${chord.open.map(s => {
          const names = ['High E', 'B', 'G', 'D', 'A', 'Low E'];
          return names[s-1];
        }).join(', ')} strings are played open.
      </p>
    </div>
  `;
  
  target.innerHTML = infoHtml;
}

// --- Dynamic Rendering & Controller ---

const AppController = {
  renderChordSelector() {
    const container = document.querySelector('.chord-selector');
    if (!container) return;
    
    const chords = Object.keys(CHORD_LIBRARY);
    container.innerHTML = chords.map((chord) => {
      const activeClass = chord === 'Am' ? 'active' : '';
      return `<button class="chord-btn ${activeClass}" data-chord="${chord}">${chord}</button>`;
    }).join('');
    
    container.querySelectorAll('.chord-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        container.querySelectorAll('.chord-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const chord = btn.getAttribute('data-chord');
        renderChordDiagram(chord);
      });
    });
  },

  init() {
    this.renderChordSelector();
    // Load state, pass callback to re-render when the server response resolves (if browser storage was empty)
    AppState.load(() => {
      this.renderAll();
    });
    this.bindEvents();
    this.renderAll();
    
    // Set active tab
    this.switchTab('dashboard');
    
    // Initialise pattern simulator
    patternSimInstance.setPattern('A');
    
    // Render default chord
    renderChordDiagram('Am');
  },

  bindEvents() {
    // Navigation menu clicks
    document.querySelectorAll('.nav-menu button').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const tab = btn.getAttribute('data-tab');
        this.switchTab(tab);
      });
    });
    
    // Sprint Mode toggle
    const sprintCheckbox = document.getElementById('sprint-mode-checkbox');
    sprintCheckbox.checked = AppState.sprintMode;
    sprintCheckbox.addEventListener('change', (e) => {
      AppState.sprintMode = e.target.checked;
      
      // If active week falls outside sprint range (index > 11), reset it to week 12 (index 11)
      if (AppState.sprintMode && AppState.activeWeek > 11) {
        AppState.activeWeek = 11;
      }
      
      AppState.save();
      this.renderAll();
    });

    // Metronome events
    document.getElementById('btn-play-metronome').addEventListener('click', () => {
      metronomeInstance.startStop();
    });
    
    document.getElementById('btn-tap-tempo').addEventListener('click', () => {
      metronomeInstance.tapTempo();
    });

    const bpmRange = document.getElementById('bpm-range');
    bpmRange.addEventListener('input', (e) => {
      metronomeInstance.setBpm(parseInt(e.target.value, 10));
    });

    document.getElementById('bpm-minus').addEventListener('click', () => {
      metronomeInstance.setBpm(metronomeInstance.bpm - 1);
    });

    document.getElementById('bpm-plus').addEventListener('click', () => {
      metronomeInstance.setBpm(metronomeInstance.bpm + 1);
    });

    const muteBtn = document.getElementById('btn-mute-metronome');
    muteBtn.addEventListener('click', () => {
      metronomeInstance.isMuted = !metronomeInstance.isMuted;
      if (metronomeInstance.isMuted) {
        muteBtn.innerHTML = '<i class="fa-solid fa-volume-xmark"></i>';
        muteBtn.classList.replace('btn-secondary', 'btn-danger');
      } else {
        muteBtn.innerHTML = '<i class="fa-solid fa-volume-high"></i>';
        muteBtn.classList.replace('btn-danger', 'btn-secondary');
      }
    });

    // Timer events
    document.getElementById('btn-timer-start').addEventListener('click', () => {
      timerInstance.startPause();
    });

    document.getElementById('btn-timer-reset').addEventListener('click', () => {
      timerInstance.reset();
    });

    document.querySelectorAll('.preset-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.preset-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const secs = parseInt(btn.getAttribute('data-time'), 10);
        timerInstance.setDuration(secs);
      });
    });

    // Practice Logger Log Week drop change
    document.getElementById('log-week').addEventListener('change', (e) => {
      const weekIdx = parseInt(e.target.value, 10);
      this.renderLoggerDrills(weekIdx);
    });

    // Form submission
    document.getElementById('practice-log-form').addEventListener('submit', (e) => {
      e.preventDefault();
      this.savePracticeLog();
    });

    // Dashboard quick buttons
    document.getElementById('dash-start-practice-btn').addEventListener('click', () => {
      // Load current active week drills into practice logger before jumping
      document.getElementById('log-week').value = AppState.activeWeek;
      this.renderLoggerDrills(AppState.activeWeek);
      
      this.switchTab('practice');
    });

    document.getElementById('dash-view-all-logs-btn').addEventListener('click', () => {
      this.switchTab('logs');
    });

    // Timeline actions
    document.getElementById('btn-advance-week').addEventListener('click', () => {
      this.advanceWeek();
    });

    // Toolkit pattern buttons
    document.querySelectorAll('.pattern-tab').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.pattern-tab').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const pattern = btn.getAttribute('data-pattern');
        patternSimInstance.setPattern(pattern);
      });
    });

    document.getElementById('btn-play-pattern').addEventListener('click', () => {
      patternSimInstance.playSimulate();
    });

    // Chord library buttons are handled dynamically in renderChordSelector()

    // Backup & Restore
    document.getElementById('btn-export-logs').addEventListener('click', () => {
      this.exportState();
    });

    document.getElementById('btn-import-logs').addEventListener('click', () => {
      document.getElementById('import-file-input').click();
    });

    document.getElementById('import-file-input').addEventListener('change', (e) => {
      this.importState(e);
    });

    document.getElementById('btn-clear-logs').addEventListener('click', () => {
      if (confirm("Are you sure you want to clear ALL practice logs and reset progress? This cannot be undone.")) {
        localStorage.clear();
        location.reload();
      }
    });
  },

  switchTab(tabId) {
    // Set active class on navbar
    document.querySelectorAll('.sidebar nav button').forEach(btn => {
      const itemTab = btn.getAttribute('data-tab');
      if (itemTab === tabId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Show active section
    document.querySelectorAll('.view-section').forEach(sec => {
      if (sec.id === `view-${tabId}`) {
        sec.classList.add('active');
      } else {
        sec.classList.remove('active');
      }
    });

    // Update Header title
    const headerTitle = document.getElementById('view-title');
    const headerSubtitle = document.getElementById('view-subtitle');

    if (tabId === 'dashboard') {
      headerTitle.innerText = "Dashboard";
      headerSubtitle.innerText = "Welcome back! Keep up the practice streak.";
    } else if (tabId === 'timeline') {
      headerTitle.innerText = "Learning Path";
      headerSubtitle.innerText = "Check your week-by-week goals and advance your techniques.";
      this.renderTimelineWeek(AppState.activeWeek);
    } else if (tabId === 'practice') {
      headerTitle.innerText = "Practice Room";
      headerSubtitle.innerText = "Use the interactive metronome and timer to structure your core sessions.";
      timerInstance.reset();
    } else if (tabId === 'toolkit') {
      headerTitle.innerText = "Guitar Toolkit";
      headerSubtitle.innerText = "Visual patterns and interactive chord library.";
    } else if (tabId === 'logs') {
      headerTitle.innerText = "Practice Logs";
      headerSubtitle.innerText = "View your historical progress and stats.";
    }

    // Stop pattern simulation if we leave toolkit
    if (tabId !== 'toolkit') {
      patternSimInstance.stop();
    }
  },

  renderAll() {
    this.renderStats();
    this.renderDashboard();
    this.renderTimelineWeeksList();
    this.renderTimelineWeek(AppState.activeWeek);
    this.renderLogsList();
    this.populateLoggerFormWeeks();
    this.renderLoggerDrills(AppState.activeWeek);
  },

  renderStats() {
    // Overall Progress
    const totalWeeks = AppState.sprintMode ? 12 : 26;
    let completedCount = 0;
    for (let i = 0; i < totalWeeks; i++) {
      if (AppState.progress.completedWeeks[i] === true) {
        completedCount++;
      }
    }
    const percent = totalWeeks > 0 ? Math.round((completedCount / totalWeeks) * 100) : 0;
    document.getElementById('overall-progress-text').innerText = `${percent}%`;
    document.getElementById('overall-progress-bar').style.width = `${percent}%`;

    // Streak
    document.getElementById('streak-count').innerText = AppState.streak;

    // Total Duration Practice
    const totalMin = AppState.logs.reduce((sum, log) => sum + parseInt(log.duration, 10), 0);
    const hrs = (totalMin / 60).toFixed(1);
    document.getElementById('stats-total-time').innerText = `${hrs} hrs`;
    document.getElementById('stats-total-sessions').innerText = AppState.logs.length;

    // Mastered songs count (Ready to advance met implies song practiced)
    document.getElementById('stats-songs-mastered').innerText = completedCount;
  },

  renderDashboard() {
    const activeWeekIndex = AppState.activeWeek;
    const weekData = guitarPlan[activeWeekIndex];
    if (!weekData) return;

    // Set Dashboard Week labels
    document.getElementById('dash-month-tag').innerText = `Month ${weekData.month}`;
    document.getElementById('dash-week-title').innerText = `Week ${weekData.week}: ${weekData.title}`;
    document.getElementById('dash-week-theme').innerText = `Month Theme: ${weekData.monthName}`;

    // Render Quick Today Core Checklist
    const quickContainer = document.getElementById('dash-quick-checklist');
    quickContainer.innerHTML = '';

    // Collect all core drills for check list
    const cores = [];
    
    // Fingerstyle Cores
    weekData.drills.fingerstyle.core.forEach((drill, idx) => {
      cores.push({ type: 'fingerstyle_core', index: idx, label: `[Fingerstyle] ${drill}` });
    });

    // Strumming Cores
    weekData.drills.strumming.core.forEach((drill, idx) => {
      cores.push({ type: 'strumming_core', index: idx, label: `[Strumming] ${drill}` });
    });

    // Ear Training
    weekData.drills.earTraining.core.forEach((drill, idx) => {
      cores.push({ type: 'ear_core', index: idx, label: `[Ear Training] ${drill}` });
    });

    let completedCount = 0;
    cores.forEach(c => {
      const key = `week_${activeWeekIndex}_${c.type}_${c.index}`;
      const isChecked = AppState.progress.checkedTasks[key] === true;
      if (isChecked) completedCount++;

      const itemEl = document.createElement('div');
      itemEl.className = `checklist-item ${isChecked ? 'checked' : ''}`;
      
      const checkInput = document.createElement('input');
      checkInput.type = 'checkbox';
      checkInput.checked = isChecked;
      
      // Update check click
      itemEl.addEventListener('click', (e) => {
        // Prevent default double triggering if checkbox was clicked
        if (e.target !== checkInput) {
          checkInput.checked = !checkInput.checked;
        }
        
        AppState.progress.checkedTasks[key] = checkInput.checked;
        AppState.save();
        this.renderAll();
      });

      const labelSpan = document.createElement('span');
      labelSpan.innerText = c.label;

      itemEl.appendChild(checkInput);
      itemEl.appendChild(labelSpan);
      quickContainer.appendChild(itemEl);
    });

    // Update progress circle on dashboard
    const percentage = cores.length > 0 ? Math.round((completedCount / cores.length) * 100) : 0;
    document.getElementById('dash-week-progress-text').innerText = `${percentage}%`;
    
    const circle = document.getElementById('dash-week-progress-circle');
    const circumference = 2 * Math.PI * 34; // r=34
    const offset = circumference - (percentage / 100) * circumference;
    circle.style.strokeDashoffset = offset;

    // Time spent on this week in logged records
    const loggedMinThisWeek = AppState.logs
      .filter(l => parseInt(l.week, 10) === activeWeekIndex)
      .reduce((sum, l) => sum + parseInt(l.duration, 10), 0);
    document.getElementById('dash-week-time-spent').innerText = `${loggedMinThisWeek}m`;
    document.getElementById('dash-week-todo-count').innerText = `${completedCount}/${cores.length}`;

    // Render Recent logs in Table
    const tbody = document.getElementById('dash-recent-logs-tbody');
    tbody.innerHTML = '';
    const sortedLogs = [...AppState.logs].sort((a, b) => new Date(b.date) - new Date(a.date));
    const recentLogs = sortedLogs.slice(0, 3); // show top 3

    if (recentLogs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="text-center text-secondary py-4">No practice sessions logged yet. Grab your guitar!</td></tr>`;
    } else {
      recentLogs.forEach(log => {
        const row = document.createElement('tr');
        const logDate = new Date(log.date);
        const dateStr = logDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
        
        row.innerHTML = `
          <td><strong>${dateStr}</strong></td>
          <td><span class="week-cell">Week ${parseInt(log.week, 10) + 1}</span></td>
          <td>${log.duration} min</td>
          <td>${log.bpm ? log.bpm + ' BPM' : '&mdash;'}</td>
          <td class="notes-cell" title="${log.notes || ''}">${log.notes || 'Routine Practice'}</td>
        `;
        tbody.appendChild(row);
      });
    }
  },

  renderTimelineWeeksList() {
    const container = document.getElementById('weeks-list-container');
    container.innerHTML = '';
    
    const limit = AppState.sprintMode ? 12 : 26;
    
    for (let i = 0; i < limit; i++) {
      const weekData = guitarPlan[i];
      const isSelected = AppState.activeWeek === i;
      const isCompleted = AppState.progress.completedWeeks[i] === true;
      
      const node = document.createElement('div');
      node.className = `week-node ${isSelected ? 'active' : ''} ${isCompleted ? 'completed' : ''}`;
      node.setAttribute('data-index', i);
      
      node.addEventListener('click', () => {
        AppState.activeWeek = i;
        AppState.save();
        this.renderAll();
      });
      
      node.innerHTML = `
        <div class="week-node-left">
          <span class="week-num">Week ${weekData.week} ${isCompleted ? '<i class="fa-solid fa-circle-check"></i>' : ''}</span>
          <span class="week-theme">${weekData.title}</span>
        </div>
        <div class="week-node-right">
          ${isSelected ? '<i class="fa-solid fa-chevron-right text-amber"></i>' : ''}
        </div>
      `;
      
      container.appendChild(node);
    }
  },

  renderTimelineWeek(weekIdx) {
    const weekData = guitarPlan[weekIdx];
    if (!weekData) return;

    // Header values
    const header = document.getElementById('week-detail-header');
    header.innerHTML = `
      <span class="month-tag">Month ${weekData.month} &bull; Week ${weekData.week}</span>
      <h2>${weekData.title}</h2>
    `;

    // Prerequisite banner
    const prereq = document.getElementById('week-prereq-banner');
    prereq.innerHTML = `
      <i class="fa-solid fa-triangle-exclamation"></i>
      <span><strong>Prerequisite:</strong> ${weekData.prerequisite}</span>
    `;

    // Render Drills helper function
    const makeChecklist = (targetElId, drillsArr, typePrefix) => {
      const targetEl = document.getElementById(targetElId);
      targetEl.innerHTML = '';
      
      if (!drillsArr || drillsArr.length === 0) {
        targetEl.innerHTML = '<p class="text-secondary text-sm">No exercises for this category.</p>';
        return;
      }

      drillsArr.forEach((drill, idx) => {
        const key = `week_${weekIdx}_${typePrefix}_${idx}`;
        const isChecked = AppState.progress.checkedTasks[key] === true;

        const itemEl = document.createElement('div');
        itemEl.className = `checklist-item ${isChecked ? 'checked' : ''}`;
        
        const checkInput = document.createElement('input');
        checkInput.type = 'checkbox';
        checkInput.checked = isChecked;
        
        itemEl.addEventListener('click', (e) => {
          if (e.target !== checkInput) {
            checkInput.checked = !checkInput.checked;
          }
          AppState.progress.checkedTasks[key] = checkInput.checked;
          AppState.save();
          this.renderAll();
        });

        const labelSpan = document.createElement('span');
        labelSpan.innerText = drill;

        itemEl.appendChild(checkInput);
        itemEl.appendChild(labelSpan);
        targetEl.appendChild(itemEl);
      });
    };

    // Render Fingerstyle
    makeChecklist('week-fingerstyle-core', weekData.drills.fingerstyle.core, 'fingerstyle_core');
    makeChecklist('week-fingerstyle-bonus', weekData.drills.fingerstyle.bonus, 'fingerstyle_bonus');

    // Render Strumming
    makeChecklist('week-strumming-core', weekData.drills.strumming.core, 'strumming_core');
    makeChecklist('week-strumming-bonus', weekData.drills.strumming.bonus, 'strumming_bonus');

    // Render Ear Training
    makeChecklist('week-ear-training', weekData.drills.earTraining.core, 'ear_core');

    // Render Song Card
    document.getElementById('song-title').innerText = weekData.practiceSong.title;
    document.getElementById('song-artist').innerText = `by ${weekData.practiceSong.artist}`;
    document.getElementById('song-description').innerText = weekData.practiceSong.description;

    // Render Ready to Advance Checklist
    const advanceContainer = document.getElementById('week-advance-criteria');
    advanceContainer.innerHTML = '';
    
    let allAdvanceMet = true;
    weekData.readyToAdvance.forEach((crit, idx) => {
      const key = `week_${weekIdx}_advance_${idx}`;
      const isChecked = AppState.progress.checkedTasks[key] === true;
      if (!isChecked) {
        allAdvanceMet = false;
      }

      const itemEl = document.createElement('div');
      itemEl.className = `checklist-item ${isChecked ? 'checked' : ''}`;
      
      const checkInput = document.createElement('input');
      checkInput.type = 'checkbox';
      checkInput.checked = isChecked;
      
      itemEl.addEventListener('click', (e) => {
        if (e.target !== checkInput) {
          checkInput.checked = !checkInput.checked;
        }
        AppState.progress.checkedTasks[key] = checkInput.checked;
        AppState.save();
        this.renderAll();
      });

      const labelSpan = document.createElement('span');
      labelSpan.innerText = crit;

      itemEl.appendChild(checkInput);
      itemEl.appendChild(labelSpan);
      advanceContainer.appendChild(itemEl);
    });

    // Handle button action
    const btnAdvance = document.getElementById('btn-advance-week');
    btnAdvance.disabled = !allAdvanceMet;
    
    // Check if it is already completed
    const isCompleted = AppState.progress.completedWeeks[weekIdx] === true;
    if (isCompleted) {
      btnAdvance.innerHTML = '<i class="fa-solid fa-circle-check"></i> Week Completed';
      btnAdvance.classList.replace('btn-success', 'btn-secondary');
      btnAdvance.disabled = true;
    } else {
      btnAdvance.innerHTML = '<i class="fa-solid fa-circle-chevron-right"></i> Advance to Next Week';
      btnAdvance.classList.replace('btn-secondary', 'btn-success');
    }
  },

  advanceWeek() {
    const currentIdx = AppState.activeWeek;
    AppState.progress.completedWeeks[currentIdx] = true;
    
    const maxWeeks = AppState.sprintMode ? 12 : 26;
    
    if (currentIdx < maxWeeks - 1) {
      AppState.activeWeek = currentIdx + 1;
      alert(`Congratulations! You have completed Week ${currentIdx + 1}. Moving to Week ${currentIdx + 2}.`);
    } else {
      alert(`AMAZING! You have completed the final week of your current timeline path! Keep practicing and revisiting your target songs.`);
    }
    
    AppState.save();
    this.renderAll();
  },

  populateLoggerFormWeeks() {
    const select = document.getElementById('log-week');
    const prevVal = select.value;
    select.innerHTML = '';
    
    const limit = AppState.sprintMode ? 12 : 26;
    for (let i = 0; i < limit; i++) {
      const opt = document.createElement('option');
      opt.value = i;
      opt.innerText = `Week ${i + 1}: ${guitarPlan[i].title}`;
      select.appendChild(opt);
    }
    
    // Restore value
    if (prevVal !== "" && parseInt(prevVal, 10) < limit) {
      select.value = prevVal;
    } else {
      select.value = AppState.activeWeek;
    }
  },

  renderLoggerDrills(weekIdx) {
    const container = document.getElementById('log-drills-checklist');
    container.innerHTML = '';
    
    const weekData = guitarPlan[weekIdx];
    if (!weekData) return;
    
    const addDrillRow = (text) => {
      const label = document.createElement('label');
      label.className = 'checkbox-group-item';
      
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = text;
      
      const span = document.createElement('span');
      span.innerText = text;
      
      label.appendChild(input);
      label.appendChild(span);
      container.appendChild(label);
    };

    // Add fingerstyle cores
    weekData.drills.fingerstyle.core.forEach(d => addDrillRow(`[Finger Core] ${d.slice(0, 40)}...`));
    weekData.drills.fingerstyle.bonus.forEach(d => addDrillRow(`[Finger Bonus] ${d.slice(0, 40)}...`));
    weekData.drills.strumming.core.forEach(d => addDrillRow(`[Strum Core] ${d.slice(0, 40)}...`));
    weekData.drills.strumming.bonus.forEach(d => addDrillRow(`[Strum Bonus] ${d.slice(0, 40)}...`));
    weekData.drills.earTraining.core.forEach(d => addDrillRow(`[Ear] ${d.slice(0, 40)}...`));
  },

  savePracticeLog() {
    const weekVal = parseInt(document.getElementById('log-week').value, 10);
    const durationVal = parseInt(document.getElementById('log-duration').value, 10) || 15;
    const bpmVal = parseInt(document.getElementById('log-bpm').value, 10) || null;
    const notesVal = document.getElementById('log-notes').value.trim();
    
    // Drills selected
    const checkedDrills = [];
    document.querySelectorAll('#log-drills-checklist input:checked').forEach(c => {
      checkedDrills.push(c.value);
    });
    
    const newLog = {
      id: 'log_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
      date: new Date().toISOString(),
      week: weekVal,
      duration: durationVal,
      bpm: bpmVal,
      drills: checkedDrills,
      notes: notesVal
    };
    
    AppState.logs.push(newLog);
    
    // Auto check matching drills in checkedTasks state to save steps for the user!
    const weekData = guitarPlan[weekVal];
    // We can auto-check checkboxes in active state if user logs them
    checkedDrills.forEach(drillText => {
      // Find matching index in weekData drills
      // Check fingerstyle core
      weekData.drills.fingerstyle.core.forEach((d, idx) => {
        if (drillText.includes(d.slice(0, 20))) AppState.progress.checkedTasks[`week_${weekVal}_fingerstyle_core_${idx}`] = true;
      });
      // Check fingerstyle bonus
      weekData.drills.fingerstyle.bonus.forEach((d, idx) => {
        if (drillText.includes(d.slice(0, 20))) AppState.progress.checkedTasks[`week_${weekVal}_fingerstyle_bonus_${idx}`] = true;
      });
      // Check strumming core
      weekData.drills.strumming.core.forEach((d, idx) => {
        if (drillText.includes(d.slice(0, 20))) AppState.progress.checkedTasks[`week_${weekVal}_strumming_core_${idx}`] = true;
      });
      // Check strumming bonus
      weekData.drills.strumming.bonus.forEach((d, idx) => {
        if (drillText.includes(d.slice(0, 20))) AppState.progress.checkedTasks[`week_${weekVal}_strumming_bonus_${idx}`] = true;
      });
      // Check ear training
      weekData.drills.earTraining.core.forEach((d, idx) => {
        if (drillText.includes(d.slice(0, 20))) AppState.progress.checkedTasks[`week_${weekVal}_ear_core_${idx}`] = true;
      });
    });

    AppState.save();
    this.renderAll();
    
    // Reset inputs
    document.getElementById('log-duration').value = 15;
    document.getElementById('log-bpm').value = '';
    document.getElementById('log-notes').value = '';
    
    // Clear selection
    document.querySelectorAll('#log-drills-checklist input').forEach(c => c.checked = false);
    
    alert("Practice session logged successfully! Your stats and streak have been updated.");
    this.switchTab('logs');
  },

  renderLogsList() {
    const tbody = document.getElementById('logs-history-tbody');
    tbody.innerHTML = '';
    
    const sortedLogs = [...AppState.logs].sort((a, b) => new Date(b.date) - new Date(a.date));
    
    if (sortedLogs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-center text-secondary py-4">No sessions logged yet. Log your first session under the Practice tab!</td></tr>`;
      return;
    }
    
    sortedLogs.forEach(log => {
      const row = document.createElement('tr');
      
      const logDate = new Date(log.date);
      const dateStr = logDate.toLocaleDateString(undefined, { 
        year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' 
      });
      
      const weekNum = parseInt(log.week, 10) + 1;
      const drillsText = log.drills && log.drills.length > 0 
        ? log.drills.map(d => `<span class="badge" style="font-size: 0.65rem; padding: 0.1rem 0.3rem; margin: 0.1rem; text-transform:none;">${d.split(']')[0] + ']'}</span>`).join('') 
        : '&mdash;';
      
      row.innerHTML = `
        <td><strong>${dateStr}</strong></td>
        <td><span class="week-cell">Week ${weekNum}</span></td>
        <td>${log.duration} min</td>
        <td>${log.bpm ? log.bpm + ' BPM' : '&mdash;'}</td>
        <td><div style="display:flex; flex-wrap:wrap; max-width: 200px;">${drillsText}</div></td>
        <td title="${log.notes || ''}" style="max-width: 200px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
          ${log.notes || '&mdash;'}
        </td>
        <td>
          <button class="btn-delete-log" data-id="${log.id}" title="Delete session record">
            <i class="fa-solid fa-trash-can"></i>
          </button>
        </td>
      `;
      
      row.querySelector('.btn-delete-log').addEventListener('click', (e) => {
        if (confirm("Are you sure you want to delete this practice log? Your streak and stats will recalculate.")) {
          this.deleteLog(log.id);
        }
      });

      tbody.appendChild(row);
    });
  },

  deleteLog(id) {
    AppState.logs = AppState.logs.filter(l => l.id !== id);
    AppState.save();
    this.renderAll();
  },

  exportState() {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify({
      activeWeek: AppState.activeWeek,
      sprintMode: AppState.sprintMode,
      progress: AppState.progress,
      logs: AppState.logs
    }, null, 2));
    
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", "acousticflow_guitar_backup.json");
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  },

  importState(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        
        if (imported.activeWeek !== undefined) AppState.activeWeek = parseInt(imported.activeWeek, 10);
        if (imported.sprintMode !== undefined) AppState.sprintMode = !!imported.sprintMode;
        if (imported.progress !== undefined) AppState.progress = imported.progress;
        if (imported.logs !== undefined) AppState.logs = imported.logs;
        
        AppState.save();
        this.renderAll();
        alert("Guitar tracker data imported successfully!");
      } catch (err) {
        alert("Error parsing backup file. Please ensure it is a valid backup JSON.");
        console.error(err);
      }
    };
    reader.readAsText(file);
  }
};

// Start the Application
window.addEventListener('DOMContentLoaded', () => {
  AppController.init();
});
