// Constants and Configuration
const SEGMENT_TYPES = {
    straight: {
        id: 'straight',
        name: 'Straight',
        defaultLength: 100,
        defaultWidth: (10),
        color: '#4CAF50',
        materialCostPerMeter: 150,
        laborCostPerMeter: 50
    },
    curve: {
        id: 'curve',
        name: 'Curve',
        defaultLength: 50,
        defaultWidth: (10),
        defaultRadius: 25,
        color: '#2196F3',
        materialCostPerMeter: 200,
        laborCostPerMeter: 75
    },
    chicane: {
        id: 'chicane',
        name: 'Chicane',
        defaultLength: 60,
        defaultWidth: (12),
        defaultAngle: 30,
        color: '#FF9800',
        materialCostPerMeter: 180,
        laborCostPerMeter: 65
    }
};

// State Management
class TrackState {
    constructor() {
        this.segments = [];
        this.selectedSegment = null;
        this.history = [[]];
        this.historyIndex = 0;
        this.enclosingRect = { width: 0, height: 0 };
    }

    addSegment(segment) {
        this.segments.push(segment);
        this.saveToHistory();
        this.calculateEnclosingRect();
        this.updateUI();
    }

    deleteSegment(id) {
        this.segments = this.segments.filter(s => s.id !== id);
        if (this.selectedSegment?.id === id) {
            this.selectedSegment = null;
        }
        this.saveToHistory();
        this.calculateEnclosingRect();
        this.updateUI();
    }

    updateSegment(id, updates) {
        const segment = this.segments.find(s => s.id === id);
        if (segment) {
            Object.assign(segment, updates);
            this.saveToHistory();
            this.calculateEnclosingRect();
            this.updateUI();
        }
    }

    selectSegment(id) {
        this.selectedSegment = this.segments.find(s => s.id === id) || null;
        this.updateUI();
    }

    clearTrack() {
        this.segments = [];
        this.selectedSegment = null;
        this.saveToHistory();
        this.calculateEnclosingRect();
        this.updateUI();
    }

    saveToHistory() {
        this.history = this.history.slice(0, this.historyIndex + 1);
        this.history.push(JSON.parse(JSON.stringify(this.segments)));
        this.historyIndex = this.history.length - 1;
        this.updateHistoryButtons();
    }

    undo() {
        if (this.historyIndex > 0) {
            this.historyIndex--;
            this.segments = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
            this.calculateEnclosingRect();
            this.updateUI();
        }
    }

    redo() {
        if (this.historyIndex < this.history.length - 1) {
            this.historyIndex++;
            this.segments = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
            this.calculateEnclosingRect();
            this.updateUI();
        }
    }

    calculateEnclosingRect() {
        if (this.segments.length === 0) {
            this.enclosingRect = { width: 0, height: 0 };
            return;
        }

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        this.segments.forEach(segment => {
            // Simplified bounding box calculation
            const x = segment.x || 0;
            const y = segment.y || 0;
            const length = segment.length || 0;
            const width = segment.width || 0;

            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x + length);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y + width);
        });

        this.enclosingRect = {
            width: Math.round(maxX - minX),
            height: Math.round(maxY - minY)
        };
    }

    calculateCosts() {
        let materialCost = 0;
        let laborCost = 0;

        this.segments.forEach(segment => {
            const type = SEGMENT_TYPES[segment.type];
            const length = segment.length || 0;

            materialCost += length * type.materialCostPerMeter;
            laborCost += length * type.laborCostPerMeter;
        });

        return {
            material: Math.round(materialCost),
            labor: Math.round(laborCost),
            total: Math.round(materialCost + laborCost)
        };
    }

    updateUI() {
        // This will be implemented to update the DOM
        updateTrackInfo(this);
        updateCostDisplay(this);
        renderTrack(this.segments);
        updatePropertiesForm(this.selectedSegment);
        updateSelectedSegmentDisplay(this.selectedSegment);
        updateDeleteButton(this.selectedSegment);
    }

    updateHistoryButtons() {
        const undoBtn = document.getElementById('undo');
        const redoBtn = document.getElementById('redo');

        undoBtn.disabled = this.historyIndex <= 0;
        redoBtn.disabled = this.historyIndex >= this.history.length - 1;
    }
}

// UI Components
class SegmentBuilderUI {
    static createSegmentElement(type) {
        const div = document.createElement('div');
        div.className = 'segment-item';
        div.dataset.type = type.id;
        div.innerHTML = `
            <div class="segment-color" style="background-color: ${type.color}"></div>
            <div class="segment-info">
                <h4>${type.name}</h4>
                <p>Drag to canvas</p>
            </div>
        `;

        div.draggable = true;
        div.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('segment-type', type.id);
        });

        return div;
    }

    static createPropertiesForm(segment, state) {
        const form = document.getElementById('properties-form');
        form.innerHTML = '';

        if (!segment) {
            form.innerHTML = '<p>Select a segment to edit properties</p>';
            return;
        }

        const type = SEGMENT_TYPES[segment.type];

        const html = `
            <div class="form-group">
                <label>Length (m)</label>
                <input type="number" id="prop-length" value="${segment.length}" min="10" max="500" step="1">
            </div>
            <div class="form-group">
                <label>Width (m)</label>
                <input type="number" id="prop-width" value="${segment.width}" min="5" max="30" step="1">
            </div>
            ${segment.type === 'curve' ? `
                <div class="form-group">
                    <label>Radius (m)</label>
                    <input type="number" id="prop-radius" value="${segment.radius}" min="10" max="100" step="1">
                </div>
            ` : ''}
            ${segment.type === 'chicane' ? `
                <div class="form-group">
                    <label>Angle (degrees)</label>
                    <input type="number" id="prop-angle" value="${segment.angle}" min="10" max="60" step="1">
                </div>
            ` : ''}
            <div class="form-group">
                <label>Position X</label>
                <input type="number" id="prop-x" value="${segment.x}" min="0" max="800" step="10">
            </div>
            <div class="form-group">
                <label>Position Y</label>
                <input type="number" id="prop-y" value="${segment.y}" min="0" max="500" step="10">
            </div>
        `;

        form.innerHTML = html;

        // Add event listeners
        ['length', 'width', 'radius', 'angle', 'x', 'y'].forEach(prop => {
            const input = document.getElementById(`prop-${prop}`);
            if (input) {
                input.addEventListener('change', (e) => {
                    const value = parseFloat(e.target.value);
                    if (!isNaN(value)) {
                        const updates = { [prop]: value };
                        state.updateSegment(segment.id, updates);
                    }
                });
            }
        });
    }
}

// Canvas Rendering
class TrackRenderer {
    static canvas = document.getElementById('track-canvas');
    static ctx = TrackRenderer.canvas.getContext('2d');

    static clear() {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }

    static renderSegments(segments, selectedId = null) {
        this.clear();

        // Draw grid
        this.drawGrid();

        // Draw segments
        segments.forEach(segment => {
            this.drawSegment(segment, segment.id === selectedId);
        });
    }

    static drawGrid() {
        this.ctx.strokeStyle = '#eee';
        this.ctx.lineWidth = 1;

        // Vertical lines
        for (let x = 0; x <= this.canvas.width; x += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }

        // Horizontal lines
        for (let y = 0; y <= this.canvas.height; y += 50) {
            this.ctx.beginPath();
            this.ctx.moveTo(0, y);
            this.ctx.lineTo(this.canvas.width, y);
            this.ctx.stroke();
        }
    }

    static drawSegment(segment, isSelected) {
        const type = SEGMENT_TYPES[segment.type];

        this.ctx.save();
        this.ctx.translate(segment.x, segment.y);

        // Draw segment
        this.ctx.fillStyle = type.color + (isSelected ? 'CC' : '99');
        this.ctx.strokeStyle = isSelected ? '#333' : '#666';
        this.ctx.lineWidth = isSelected ? 3 : 2;

        if (segment.type === 'straight') {
            this.ctx.fillRect(0, 0, segment.length, segment.width);
            this.ctx.strokeRect(0, 0, segment.length, segment.width);
        } else if (segment.type === 'curve') {
            this.drawCurve(segment);
        } else if (segment.type === 'chicane') {
            this.drawChicane(segment);
        }

        // Draw label
        this.ctx.fillStyle = '#000';
        this.ctx.font = '12px Arial';
        this.ctx.fillText(`${type.name} ${segment.length}m`, 5, 15);

        this.ctx.restore();
    }

    static drawCurve(segment) {
        this.ctx.beginPath();
        this.ctx.arc(
            segment.radius,
            segment.radius,
            segment.radius,
            0,
            Math.PI,
            false
        );
        this.ctx.lineTo(segment.radius * 2, segment.radius + segment.width);
        this.ctx.arc(
            segment.radius,
            segment.radius + segment.width,
            segment.radius,
            Math.PI,
            0,
            true
        );
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();
    }

    static drawChicane(segment) {
        const angle = (segment.angle || 30) * Math.PI / 180;
        const offset = segment.length * 0.3;

        this.ctx.beginPath();
        this.ctx.moveTo(0, 0);
        this.ctx.lineTo(segment.length * 0.7, 0);
        this.ctx.lineTo(
            segment.length * 0.7 + Math.cos(angle) * offset,
            Math.sin(angle) * offset
        );
        this.ctx.lineTo(
            segment.length * 0.7 + Math.cos(angle) * offset - segment.length * 0.7,
            Math.sin(angle) * offset
        );
        this.ctx.lineTo(
            Math.cos(angle) * offset - segment.length * 0.7,
            Math.sin(angle) * offset + segment.width
        );
        this.ctx.lineTo(
            segment.length * 0.7 + Math.cos(angle) * offset,
            Math.sin(angle) * offset + segment.width
        );
        this.ctx.lineTo(segment.length * 0.7, segment.width);
        this.ctx.lineTo(0, segment.width);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();
    }
}

// Utility Functions
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

function updateTrackInfo(state) {
    document.getElementById('total-length').textContent =
        state.segments.reduce((sum, s) => sum + (s.length || 0), 0) + ' m';

    document.getElementById('total-width').textContent =
        state.segments.reduce((sum, s) => sum + (s.width || 0), 0) + ' m';

    document.getElementById('enclosing-rect').textContent =
        `${state.enclosingRect.width}m × ${state.enclosingRect.height}m`;
}

function updateCostDisplay(state) {
    const costs = state.calculateCosts();

    document.getElementById('material-cost').textContent = `$${costs.material}`;
    document.getElementById('labor-cost').textContent = `$${costs.labor}`;
    document.getElementById('total-cost').textContent = `$${costs.total}`;
}

function renderTrack(segments) {
    TrackRenderer.renderSegments(segments, state.selectedSegment?.id);
}

function updatePropertiesForm(segment) {
    SegmentBuilderUI.createPropertiesForm(segment, state);
}

function updateSelectedSegmentDisplay(segment) {
    const display = document.getElementById('selected-segment');
    if (segment) {
        const type = SEGMENT_TYPES[segment.type];
        display.textContent = `${type.name} (${segment.length}m)`;
    } else {
        display.textContent = 'None';
    }
}

function updateDeleteButton(segment) {
    document.getElementById('delete-selected').disabled = !segment;
}

// Application Initialization
let state;

function initApp() {
    state = new TrackState();

    // Initialize segments list
    const segmentsList = document.getElementById('segments-list');
    Object.values(SEGMENT_TYPES).forEach(type => {
        segmentsList.appendChild(SegmentBuilderUI.createSegmentElement(type));
    });

    // Initialize canvas drop zone
    const canvas = document.getElementById('track-canvas');

    canvas.addEventListener('dragover', (e) => {
        e.preventDefault();
    });

    canvas.addEventListener('drop', (e) => {
        e.preventDefault();
        const typeId = e.dataTransfer.getData('segment-type');
        const type = SEGMENT_TYPES[typeId];

        if (type) {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left - type.defaultLength / 2;
            const y = e.clientY - rect.top - type.defaultWidth / 2;

            const segment = {
                id: generateId(),
                type: type.id,
                length: type.defaultLength,
                width: type.defaultWidth,
                x: Math.max(0, Math.min(x, canvas.width - type.defaultLength)),
                y: Math.max(0, Math.min(y, canvas.height - type.defaultWidth))
            };

            if (type.id === 'curve') {
                segment.radius = type.defaultRadius;
            } else if (type.id === 'chicane') {
                segment.angle = type.defaultAngle;
            }

            state.addSegment(segment);
            state.selectSegment(segment.id);
        }
    });

    // Canvas click to select segments
    canvas.addEventListener('click', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Find clicked segment (simple bounding box check)
        const clickedSegment = state.segments.find(segment => {
            return x >= segment.x &&
                x <= segment.x + segment.length &&
                y >= segment.y &&
                y <= segment.y + segment.width;
        });

        if (clickedSegment) {
            state.selectSegment(clickedSegment.id);
        } else {
            state.selectSegment(null);
        }
    });

    // Control buttons
    document.getElementById('clear-track').addEventListener('click', () => {
        if (confirm('Are you sure you want to clear the entire track?')) {
            state.clearTrack();
        }
    });

    document.getElementById('delete-selected').addEventListener('click', () => {
        if (state.selectedSegment) {
            state.deleteSegment(state.selectedSegment.id);
        }
    });

    document.getElementById('undo').addEventListener('click', () => state.undo());
    document.getElementById('redo').addEventListener('click', () => state.redo());

    // Initialize UI
    state.updateUI();

    // Auto-save to localStorage
    setInterval(() => {
        if (state.segments.length > 0) {
            localStorage.setItem('racetrack-state', JSON.stringify(state.segments));
        }
    }, 5000);

    // Load from localStorage
    const saved = localStorage.getItem('racetrack-state');
    if (saved) {
        try {
            const segments = JSON.parse(saved);
            segments.forEach(segment => {
                state.addSegment(segment);
            });
        } catch (e) {
            console.error('Failed to load saved state:', e);
        }
    }
}

// Start the application when DOM is loaded
document.addEventListener('DOMContentLoaded', initApp);