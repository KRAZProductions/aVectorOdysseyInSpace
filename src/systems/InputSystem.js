/**
 * Input System
 * Handles keyboard and mouse input for the game
 */
class InputSystem {
    constructor() {
        this.keys = {};
        this.mousePos = { x: 0, y: 0 };
        this.mousePressed = false;
        this.canvas = null;
        
        // Key state tracking
        this.keyPressed = {};
        this.keyReleased = {};
        
        // Gamepad support
        this.gamepadIndex = null; // index of the active gamepad
        this.gamepadConnected = false;
        this.gamepadDeadzone = 0.3; // stick deadzone threshold
        // previous synthesized states so we can generate press/release events
        this._prevSynthKeys = {};
    // last raw gamepad state snapshot
    this._lastGamepadState = { connected: false, axes: [], buttons: [] };
        
        // Fire button tracking (Step 2: Single-button control scheme)
        this.fireButtonHoldStart = 0;
        this.fireButtonHeld = false;
    }
    
    init(canvas) {
        this.canvas = canvas;
        this.setupEventListeners();
        console.log('InputSystem initialized');
    }
    
    setupEventListeners() {
        // Keyboard events
        document.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('keyup', (e) => this.handleKeyUp(e));
        
        // Mouse events
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        
        // Prevent context menu on right click
        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

        // Gamepad connect/disconnect
        window.addEventListener('gamepadconnected', (e) => {
            // Prefer the first connected gamepad
            if (this.gamepadIndex === null) {
                this.gamepadIndex = e.gamepad.index;
            }
            this.gamepadConnected = true;
            console.log('Gamepad connected:', e.gamepad.id, 'index', e.gamepad.index);
        });

        window.addEventListener('gamepaddisconnected', (e) => {
            if (this.gamepadIndex === e.gamepad.index) {
                this.gamepadIndex = null;
            }
            // check if any other gamepads remain
            const pads = navigator.getGamepads ? navigator.getGamepads() : [];
            this.gamepadConnected = !!Array.from(pads).find(p => p);
            console.log('Gamepad disconnected:', e.gamepad.id, 'index', e.gamepad.index);
        });
    }

    // Poll gamepads and synthesize key states so existing mode code (which checks
    // key codes like ArrowLeft/Space) works without modification.
    update() {
        // Poll keyboard/mouse state already handled by events. Only poll gamepad here.
        const pads = (navigator.getGamepads && navigator.getGamepads()) || [];
        let gp = null;

        // Choose a gamepad: prefer stored index, otherwise first non-null
        if (this.gamepadIndex !== null) {
            gp = pads[this.gamepadIndex] || null;
        } else {
            for (let i = 0; i < pads.length; i++) {
                if (pads[i]) { gp = pads[i]; this.gamepadIndex = i; break; }
            }
        }

        if (!gp) {
            this.gamepadConnected = false;
            // clear any synthesized keys if they were set previously
            this._synthesizeKeys({}, true);
            this._lastGamepadState = { connected: false, axes: [], buttons: [] };
            return;
        }

        this.gamepadConnected = true;

        // Map common controller layout -> synthesize Arrow keys + Space (fire)
        const lx = gp.axes[0] || 0; // left stick X
        const ly = gp.axes[1] || 0; // left stick Y
        const threshold = this.gamepadDeadzone;

        const synth = {};
        synth['ArrowLeft'] = lx < -threshold;
        synth['ArrowRight'] = lx > threshold;
        synth['ArrowUp'] = ly < -threshold;
        synth['ArrowDown'] = ly > threshold;

        // Buttons: standard mapping - button 0 is usually 'A' / primary action
        const btn0 = gp.buttons && gp.buttons[0];
        synth['Space'] = !!(btn0 && (btn0.pressed || btn0.value > 0.5));

        // Optional: map start (button 9) to Enter, and back/select (8) to Escape
        const btn9 = gp.buttons && gp.buttons[9];
        const btn8 = gp.buttons && gp.buttons[8];
        synth['Enter'] = !!(btn9 && (btn9.pressed || btn9.value > 0.5));
        synth['Escape'] = !!(btn8 && (btn8.pressed || btn8.value > 0.5));

        // Apply synthesized keys (and produce keyPressed/keyReleased events)
        this._synthesizeKeys(synth);

        // Store a small snapshot of raw gamepad data for optional direct use
        this._lastGamepadState = {
            connected: true,
            axes: gp.axes ? Array.from(gp.axes) : [],
            buttons: gp.buttons ? Array.from(gp.buttons).map(b => ({ pressed: !!b.pressed, value: b.value })) : []
        };
    }

    _synthesizeKeys(synthMap, forceClear = false) {
        // synthMap: { 'ArrowLeft': true, 'Space': false }
        const keysToUpdate = new Set([...Object.keys(synthMap), ...Object.keys(this._prevSynthKeys)]);

        keysToUpdate.forEach((k) => {
            const prev = !!this._prevSynthKeys[k];
            const now = !!synthMap[k];

            if (forceClear && prev) {
                // treat as released
                this.keys[k] = false;
                this.keyReleased[k] = true;
                // update fire button state if we're clearing space
                if (k === 'Space') {
                    this.fireButtonHeld = false;
                    this.fireButtonHoldStart = 0;
                }
            } else {
                if (now && !prev) {
                    // pressed this frame
                    this.keyPressed[k] = true;
                    this.keys[k] = true;
                    if (k === 'Space' && !this.fireButtonHeld) {
                        this.fireButtonHeld = true;
                        this.fireButtonHoldStart = Date.now();
                    }
                } else if (!now && prev) {
                    // released this frame
                    this.keyReleased[k] = true;
                    this.keys[k] = false;
                    if (k === 'Space') {
                        this.fireButtonHeld = false;
                        this.fireButtonHoldStart = 0;
                    }
                } else {
                    // stable state: keep current 'keys' value but ensure defined
                    this.keys[k] = !!now;
                }
            }
        });

        // store for next frame
        this._prevSynthKeys = { ...synthMap };
    }

    isGamepadConnected() {
        return this.gamepadConnected;
    }

    // Return last-polled raw gamepad data (axes/buttons). Non-null but may be empty.
    getGamepadState() {
        return { ...this._lastGamepadState };
    }
    
    handleKeyDown(event) {
        this.keys[event.code] = true;
        this.keyPressed[event.code] = true;
        
        // Fire button hold tracking (Space key is our fire button)
        if (event.code === 'Space' && !this.fireButtonHeld) {
            this.fireButtonHeld = true;
            this.fireButtonHoldStart = Date.now();
        }
        
        // Prevent default behavior for game keys
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Enter', 'Escape'].includes(event.code)) {
            event.preventDefault();
        }
    }
    
    handleKeyUp(event) {
        this.keys[event.code] = false;
        this.keyReleased[event.code] = true;
        
        // Fire button hold tracking
        if (event.code === 'Space') {
            this.fireButtonHeld = false;
            this.fireButtonHoldStart = 0;
        }
    }
    
    handleMouseMove(event) {
        const logical = Viewport.clientToLogical(event.clientX, event.clientY);
        this.mousePos.x = logical.x;
        this.mousePos.y = logical.y;
    }
    
    handleMouseDown(event) {
        this.mousePressed = true;
        event.preventDefault();
    }
    
    handleMouseUp(event) {
        this.mousePressed = false;
    }
    
    // Check if key is currently held down
    isKeyDown(keyCode) {
        return !!this.keys[keyCode];
    }
    
    // Check if key was just pressed this frame
    isKeyPressed(keyCode) {
        return !!this.keyPressed[keyCode];
    }
    
    // Check if key was just released this frame
    isKeyReleased(keyCode) {
        return !!this.keyReleased[keyCode];
    }
    
    // Get mouse position
    getMousePos() {
        return { ...this.mousePos };
    }
    
    // Check if mouse is pressed
    isMousePressed() {
        return this.mousePressed;
    }
    
    // Step 2: Fire button methods for single-button control scheme
    isFirePressed() {
        return this.isKeyPressed('Space');
    }
    
    isFireHeld() {
        return this.fireButtonHeld;
    }
    
    getFireHoldDuration() {
        if (this.fireButtonHeld) {
            return Date.now() - this.fireButtonHoldStart;
        }
        return 0;
    }
    
    // Check if fire button is held for speed boost (500ms threshold)
    isSpeedBoostActive() {
        return this.getFireHoldDuration() > 500;
    }
    
    // Mouse input methods
    getMousePosition() {
        return { x: this.mousePos.x, y: this.mousePos.y };
    }
    
    isMousePressed() {
        return this.mousePressed;
    }
    
    // Clear frame-specific input states (call at end of each frame)
    clearFrameStates() {
        this.keyPressed = {};
        this.keyReleased = {};
        this.mousePressed = false; // Reset mouse pressed state each frame
    }
}
