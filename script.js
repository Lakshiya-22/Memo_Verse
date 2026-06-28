// ==========================================================================
// DOM ELEMENTS & GLOBAL CONFIG
// ==========================================================================
const board = document.getElementById("board");
const addBtn = document.getElementById("addBtn");
const themeBtn = document.getElementById("themeBtn");
const search = document.getElementById("search");

const colors = [
    "#FFF9A5", // Pastel Yellow
    "#FFC8DD", // Pastel Pink
    "#BDE0FE", // Pastel Blue
    "#C7F9CC", // Pastel Green
    "#E5D4FF", // Pastel Purple
    "#FFE5B4"  // Pastel Orange
];

let zIndex = 10;
let isSavingBlocked = false; // Flag to prevent redundant save calls during batch loads

// ==========================================================================
// NOTE PERSISTENCE (SAVE & LOAD)
// ==========================================================================

/**
 * Saves the current state of all notes to localStorage.
 */
function saveNotes() {
    if (isSavingBlocked) return;

    const notes = [];
    document.querySelectorAll(".note").forEach(note => {
        const textarea = note.querySelector("textarea");
        notes.push({
            text: textarea ? textarea.value : "",
            left: note.style.left,
            top: note.style.top,
            width: note.style.width,
            height: note.style.height,
            color: note.style.background,
            rotation: note.dataset.rotation || "0",
            pinned: note.classList.contains("pinned")
        });
    });

    localStorage.setItem("memoVerseNotes", JSON.stringify(notes));
    adjustBoardHeight();
}

/**
 * Dynamically adjusts the board container height to prevent overlapping with the footer.
 */
function adjustBoardHeight() {
    let maxBottom = 0;
    document.querySelectorAll(".note").forEach(note => {
        const bottom = note.offsetTop + note.offsetHeight;
        if (bottom > maxBottom) {
            maxBottom = bottom;
        }
    });

    // Ensure board height spans at least below the lowest note
    if (maxBottom > 0) {
        board.style.height = `${maxBottom + 80}px`; // 80px padding before the footer
    } else {
        board.style.height = "";
    }
}

// ==========================================================================
// NOTE CREATION & INTERACTION
// ==========================================================================

/**
 * Creates and appends a note to the board.
 * @param {Object} data - Initial data for the note.
 */
function createNote(data = {}) {
    const note = document.createElement("div");
    note.classList.add("note");

    // Color Setup
    const color = data.color || colors[Math.floor(Math.random() * colors.length)];
    note.style.background = color;

    // Positioning Setup
    if (window.innerWidth <= 768) {
        const existingCount = board.querySelectorAll(".note").length;
        
        let parsedTop = data.top ? parseFloat(data.top) : null;
        let parsedLeft = data.left ? parseFloat(data.left) : null;
        
        // If restoring a desktop coordinate that is too high on mobile, push it down below header
        // Using a vertical spacing offset of 220px to prevent overlapping notes
        if (parsedTop !== null && parsedTop < 225) {
            parsedTop = 225 + (existingCount * 220);
        }
        
        // Keep note within mobile screen limits if restored from wider desktop view
        if (parsedLeft !== null) {
            parsedLeft = Math.max(15, Math.min(parsedLeft, window.innerWidth - 255));
        }
        
        note.style.left = parsedLeft !== null ? `${parsedLeft}px` : `15px`;
        note.style.top = parsedTop !== null ? `${parsedTop}px` : `${225 + (existingCount * 220)}px`;
    } else {
        note.style.left = data.left || `${Math.random() * (window.innerWidth - 320) + 40}px`;
        note.style.top = data.top || `${Math.random() * (window.innerHeight - 300) + 120}px`;
    }

    // Size Setup
    if (data.width) note.style.width = data.width;
    if (data.height) note.style.height = data.height;

    // Rotation Setup (All screens)
    const rotations = [-4, -2, 0, 2, 4];
    const rotation = data.rotation !== undefined ? data.rotation : rotations[Math.floor(Math.random() * rotations.length)];
    note.dataset.rotation = rotation;
    note.style.setProperty("--rot", `${rotation}deg`);
    note.style.transform = `rotate(${rotation}deg)`;

    // Pinned Status Setup
    if (data.pinned) {
        note.classList.add("pinned");
    }

    // Build Note HTML Structure
    note.innerHTML = `
        <div class="note-header">
            <button class="note-btn pinBtn" title="Pin Note" aria-label="Pin Note">📌</button>
            <div class="note-actions">
                <button class="note-btn colorBtn" title="Change Color" aria-label="Change Color">🎨</button>
                <button class="note-btn deleteBtn" title="Delete Note" aria-label="Delete Note">🗑️</button>
            </div>
        </div>
        <textarea placeholder="Write your note here..." aria-label="Note Content">${data.text || ""}</textarea>
        <div class="resize-handle" title="Resize Note"></div>
    `;

    board.appendChild(note);

    // Dynamic layer ordering on interaction
    note.addEventListener("mousedown", () => {
        if (!note.classList.contains("pinned")) {
            note.style.zIndex = ++zIndex;
        }
    });

    note.addEventListener("touchstart", () => {
        if (!note.classList.contains("pinned")) {
            note.style.zIndex = ++zIndex;
        }
    }, { passive: true });

    // Textarea Auto-save
    const textarea = note.querySelector("textarea");
    textarea.addEventListener("input", saveNotes);

    // Event Listener: Delete Note
    note.querySelector(".deleteBtn").addEventListener("click", (e) => {
        e.stopPropagation();
        
        if (confirm("Delete this note?")) {
            // Custom animated delete
            note.classList.add("deleting");
            setTimeout(() => {
                note.remove();
                saveNotes();
            }, 300); // matches the CSS transition time
        }
    });

    // Event Listener: Change Color
    note.querySelector(".colorBtn").addEventListener("click", (e) => {
        e.stopPropagation();
        let currentColor = note.style.background;
        let nextColor;
        
        // Loop to find a different color
        do {
            nextColor = colors[Math.floor(Math.random() * colors.length)];
        } while (nextColor === currentColor && colors.length > 1);

        note.style.background = nextColor;
        saveNotes();
    });

    // Event Listener: Toggle Pin Status
    note.querySelector(".pinBtn").addEventListener("click", (e) => {
        e.stopPropagation();
        note.classList.toggle("pinned");
        
        if (note.classList.contains("pinned")) {
            note.style.zIndex = 9999;
        } else {
            note.style.zIndex = ++zIndex;
        }
        
        saveNotes();
    });

    // Setup Dragging Capability
    setupDragging(note);

    // Setup Resizing Observer (to persist manual resizing)
    setupResizeObserver(note);

    // Setup Custom Resize Handle (touch and mouse support)
    setupCustomResize(note);

    saveNotes();
}

// ==========================================================================
// DRAG & DROP SYSTEM (TOUCH + MOUSE SUPPORT)
// ==========================================================================

/**
 * Setup mouse and touch dragging for a note.
 * @param {HTMLElement} note - The note element.
 */
function setupDragging(note) {
    let startX, startY, startLeft, startTop;
    let activeDrag = false;

    // Enable dragging on all screens as long as the note is not pinned
    function isDraggingAllowed() {
        return !note.classList.contains("pinned");
    }

    function handleStart(e) {
        if (!isDraggingAllowed()) return;

        // Prevent dragging when typing or clicking control buttons
        if (
            e.target.tagName === "TEXTAREA" ||
            e.target.classList.contains("note-btn")
        ) {
            return;
        }

        // Avoid drag trigger when user clicks near bottom-right corner to resize
        const rect = note.getBoundingClientRect();
        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;
        
        const isResizeClick = (clientX - rect.left > rect.width - 24) && 
                              (clientY - rect.top > rect.height - 24);
        if (isResizeClick) return;

        activeDrag = true;
        
        // Capture initial positions
        startX = clientX;
        startY = clientY;
        startLeft = note.offsetLeft;
        startTop = note.offsetTop;

        // Apply visual active state
        note.style.transition = "none"; // disable transitions during drag for high performance
        note.style.transform = "scale(1.02) rotate(0deg)";

        if (e.type === 'mousedown') {
            document.addEventListener("mousemove", handleMove);
            document.addEventListener("mouseup", handleStop);
        } else if (e.type === 'touchstart') {
            document.addEventListener("touchmove", handleMove, { passive: false });
            document.addEventListener("touchend", handleStop);
        }
    }

    function handleMove(e) {
        if (!activeDrag) return;

        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

        // Calculate and set new positions
        const deltaX = clientX - startX;
        const deltaY = clientY - startY;

        // Keep note within reasonable board boundaries
        let newLeft = startLeft + deltaX;
        let newTop = startTop + deltaY;

        // Constrain horizontally
        newLeft = Math.max(10, Math.min(newLeft, window.innerWidth - note.offsetWidth - 10));
        // Constrain vertically (avoid covering the header)
        const headerEl = document.querySelector(".app-header");
        const headerHeight = headerEl ? headerEl.offsetHeight : 100;
        newTop = Math.max(headerHeight + 10, newTop);

        note.style.left = `${newLeft}px`;
        note.style.top = `${newTop}px`;
        adjustBoardHeight();

        // Prevent page scroll when dragging on touch devices
        if (e.cancelable) {
            e.preventDefault();
        }
    }

    function handleStop(e) {
        if (!activeDrag) return;
        activeDrag = false;

        // Re-apply rotation styling transition
        note.style.transition = "";
        const rotation = note.dataset.rotation || "0";
        note.style.transform = `rotate(${rotation}deg)`;

        // Remove listeners
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleStop);
        document.removeEventListener("touchmove", handleMove);
        document.removeEventListener("touchend", handleStop);

        saveNotes();
    }

    note.addEventListener("mousedown", handleStart);
    note.addEventListener("touchstart", handleStart, { passive: true });
}

// ==========================================================================
// RESIZE DETECTOR (AUTO-SAVE DIMENSIONS)
// ==========================================================================

/**
 * Detects note resize actions to save updated dimensions to localStorage.
 * @param {HTMLElement} note - The note element.
 */
function setupResizeObserver(note) {
    if (typeof ResizeObserver === "undefined") {
        // Fallback for older browsers
        note.addEventListener("mouseup", saveNotes);
        note.addEventListener("touchend", saveNotes, { passive: true });
        return;
    }

    let initialLoad = true;
    const observer = new ResizeObserver(() => {
        // Skip the initial layout calculation on load
        if (initialLoad) {
            initialLoad = false;
            return;
        }
        saveNotes();
    });

    observer.observe(note);
}

/**
 * Setup custom touch and mouse resizing handlers for a note.
 * @param {HTMLElement} note - The note element.
 */
function setupCustomResize(note) {
    const handle = note.querySelector(".resize-handle");
    if (!handle) return;

    let startWidth, startHeight, startX, startY;
    let activeResize = false;

    function handleStart(e) {
        // Prevent event bubbling so dragging doesn't trigger
        e.stopPropagation();
        e.preventDefault();

        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

        startX = clientX;
        startY = clientY;
        startWidth = note.offsetWidth;
        startHeight = note.offsetHeight;

        activeResize = true;
        note.style.transition = "none";

        if (e.type === 'mousedown') {
            document.addEventListener("mousemove", handleMove);
            document.addEventListener("mouseup", handleStop);
        } else if (e.type === 'touchstart') {
            document.addEventListener("touchmove", handleMove, { passive: false });
            document.addEventListener("touchend", handleStop);
        }
    }

    function handleMove(e) {
        if (!activeResize) return;

        const clientX = e.type.startsWith('touch') ? e.touches[0].clientX : e.clientX;
        const clientY = e.type.startsWith('touch') ? e.touches[0].clientY : e.clientY;

        // Calculate size adjustments
        const deltaX = clientX - startX;
        const deltaY = clientY - startY;

        const newWidth = Math.max(180, startWidth + deltaX);
        const newHeight = Math.max(140, startHeight + deltaY);

        note.style.width = `${newWidth}px`;
        note.style.height = `${newHeight}px`;
        adjustBoardHeight();

        if (e.cancelable) {
            e.preventDefault();
        }
    }

    function handleStop() {
        if (!activeResize) return;
        activeResize = false;

        note.style.transition = "";

        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleStop);
        document.removeEventListener("touchmove", handleMove);
        document.removeEventListener("touchend", handleStop);

        saveNotes();
    }

    handle.addEventListener("mousedown", handleStart);
    handle.addEventListener("touchstart", handleStart, { passive: false });
}

// ==========================================================================
// TOP BAR CONTROLS (ADD, THEME & SEARCH)
// ==========================================================================

// Add Note Button
addBtn.addEventListener("click", () => {
    createNote();
});

// Theme Management Function
function updateThemeUI(isDark) {
    const themeIcon = themeBtn.querySelector(".theme-icon");
    const themeText = themeBtn.querySelector(".btn-text") || themeBtn.querySelector(".theme-text");

    if (isDark) {
        document.body.classList.add("dark");
        if (themeIcon) themeIcon.textContent = "☀️";
        if (themeText) themeText.textContent = "Light Mode";
    } else {
        document.body.classList.remove("dark");
        if (themeIcon) themeIcon.textContent = "🌙";
        if (themeText) themeText.textContent = "Dark Mode";
    }
}

// Toggle Theme Event
themeBtn.addEventListener("click", () => {
    const isDark = !document.body.classList.contains("dark");
    localStorage.setItem("theme", isDark ? "dark" : "light");
    updateThemeUI(isDark);
});

// Restore Theme Preference on startup
const savedTheme = localStorage.getItem("theme");
const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
const initAsDark = savedTheme === "dark" || (!savedTheme && systemPrefersDark);
updateThemeUI(initAsDark);

// Search Filtering (Smooth fade out)
search.addEventListener("input", function () {
    const query = this.value.toLowerCase().trim();

    document.querySelectorAll(".note").forEach(note => {
        const textarea = note.querySelector("textarea");
        const text = textarea ? textarea.value.toLowerCase() : "";

        if (query === "" || text.includes(query)) {
            note.classList.remove("hidden-note");
        } else {
            note.classList.add("hidden-note");
        }
    });
});

// ==========================================================================
// APP INITIALIZATION
// ==========================================================================
function initBoard() {
    isSavingBlocked = true; // block save requests during setup

    const savedNotes = JSON.parse(localStorage.getItem("memoVerseNotes")) || [];

    if (savedNotes.length > 0) {
        savedNotes.forEach(noteData => {
            createNote(noteData);
        });
    } else {
        // Create detailed onboarding notes with static desktop coordinates to avoid overlapping
        createNote({
            text: "📌 Welcome to MemoVerse!\n\nThis is a digital pinboard for your thoughts, tasks, and ideas.",
            color: colors[0],
            left: "60px",
            top: "140px",
            rotation: -2
        });

        createNote({
            text: "🎨 Personalize Your Board:\n\nClick the palette icon to cycle through colors, or drag notes around on desktop/mobile to reorganize them.",
            color: colors[1],
            left: "350px",
            top: "160px",
            rotation: 2
        });

        createNote({
            text: "💡 Quick Tips:\n\n• Use the Search bar to filter notes\n• Click the Pushpin to lock dragging\n• Toggle Dark Mode in the toolbar",
            color: colors[2],
            left: "640px",
            top: "140px",
            rotation: -1
        });
    }

    isSavingBlocked = false; // re-enable saving for future changes
    saveNotes(); // save initial board setup if it was empty
}

// Start the app when content is fully loaded
document.addEventListener("DOMContentLoaded", initBoard);
// Fallback if DOMContentLoaded already fired
if (document.readyState === "interactive" || document.readyState === "complete") {
    initBoard();
}
