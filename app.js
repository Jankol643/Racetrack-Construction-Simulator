import { SEGMENT_TYPES, SNAP_CONFIG } from './constants.js';

// State Management
class TrackState {
    constructor() {
        this.segments = [];
        this.selectedSegment = null;
        this.history = [[]];
        this.historyIndex = 0;
        this.enclosingRect = { width: 0, height: 0 };
        this.draggingSegment = null;
        this.dragOffset = { x: 0, y: 0 };
        this.snapToGrid = true; // Grid snap ON as requested
        this.snapToSegments = false; // Segment snap OFF as requested
        this.gridSize = 10;
        this.snappedPairs = new Map();
        this.totalTrackDistance = 0;
    }

    calculateTotalDistance() {
        let distance = 0;
        this.segments.forEach(segment => {
            distance += segment.length;
        });
        this.totalTrackDistance = distance;
        return distance;
    }

    addSegment(segment) {
        // Calculate actual length for curves based on radius
        if (segment.type === 'curve') {
            segment.length = Math.round(Math.PI * segment.radius * segment.angle / 180);
        }

        this.segments.push(segment);

        // Check for snapping with existing segments
        if (this.snapToSegments) {
            this.checkAndApplySnapping(segment);
        }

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
            // For curves, recalculate length when radius changes
            if (segment.type === 'curve' && updates.radius) {
                updates.length = Math.round(Math.PI * updates.radius * segment.angle / 180);
            }

            Object.assign(segment, updates);

            // Check if segment was snapped and update snapped pairs
            const snappedTo = this.getSnappedSegment(id);
            if (snappedTo && this.snapToSegments) {
                this.checkSnapDistance(segment, snappedTo);
            }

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
        if (this.segments.length == 0) {
            this.enclosingRect = { width: 0, height: 0 };
            return;
        }

        let minX = Infinity, maxX = -Infinity;
        let minY = Infinity, maxY = -Infinity;

        this.segments.forEach(segment => {
            // Calculate bounding box for each segment
            const bounds = this.getSegmentBounds(segment);

            minX = Math.min(minX, bounds.minX);
            maxX = Math.max(maxX, bounds.maxX);
            minY = Math.min(minY, bounds.minY);
            maxY = Math.max(maxY, bounds.maxY);
        });

        this.enclosingRect = {
            width: Math.round(maxX - minX),
            height: Math.round(maxY - minY)
        };
    }

    getSegmentBounds(segment) {
        if (segment.type === 'straight') {
            return {
                minX: segment.x,
                maxX: segment.x + segment.length,
                minY: segment.y,
                maxY: segment.y + segment.width
            };
        } else if (segment.type === 'curve') {
            const radius = segment.radius;
            const direction = segment.direction;
            const isRightTurn = direction === 'right';

            // Calculate curve bounding box
            let minX, maxX, minY, maxY;

            if (isRightTurn) {
                // Right turn: extends to right and up
                minX = segment.x;
                maxX = segment.x + radius;
                minY = segment.y - radius;  // Note: negative because curve goes upward
                maxY = segment.y;
            } else {
                // Left turn: extends to left and up
                minX = segment.x - radius;
                maxX = segment.x;
                minY = segment.y - radius;  // Note: negative because curve goes upward
                maxY = segment.y;
            }

            // Add width to the bounds (track has thickness)
            // Since curves go upward, we need to adjust minY for the track width
            minY -= segment.width;

            return { minX, maxX, minY, maxY };
        } else if (segment.type === 'chicane') {
            // Chicane bounding box calculation
            const angle = segment.angle * Math.PI / 180;
            const offset = segment.length * 0.3;

            return {
                minX: segment.x,
                maxX: segment.x + segment.length,
                minY: segment.y,
                maxY: segment.y + segment.width + Math.sin(angle) * offset
            };
        }

        return { minX: segment.x, maxX: segment.x + segment.length, minY: segment.y, maxY: segment.y + segment.width };
    }

    calculateCosts() {
        let materialCost = 0;
        let laborCost = (0);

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
        updateTrackInfo(this);
        updateCostDisplay(this);
        renderTrack(this.segments);
        updatePropertiesForm(this.selectedSegment);
        updateSelectedSegmentDisplay(this.selectedSegment);
        updateDeleteButton(this.selectedSegment);
        updateGridToggle(this.snapToGrid);
        updateSnapToggle(this.snapToSegments);
        updateDistanceDisplay(this.totalTrackDistance);
    }

    updateHistoryButtons() {
        const undoBtn = document.getElementById('undo');
        const redoBtn = document.getElementById('redo');

        undoBtn.disabled = this.historyIndex <= 0;
        redoBtn.disabled = this.historyIndex >= this.history.length - 1;
    }

    startDrag(id, clientX, clientY) {
        const segment = this.segments.find(s => s.id === id);
        if (segment) {
            this.draggingSegment = segment;
            const canvas = document.getElementById('track-canvas');
            const rect = canvas.getBoundingClientRect();

            this.dragOffset.x = clientX - rect.left - segment.x;
            this.dragOffset.y = clientY - rect.top - segment.y;

            this.selectSegment(id);
        }
    }

    updateDrag(clientX, clientY) {
        if (this.draggingSegment) {
            const canvas = document.getElementById('track-canvas');
            const rect = canvas.getBoundingClientRect();

            let newX = clientX - rect.left - this.dragOffset.x;
            let newY = clientY - rect.top - this.dragOffset.y;

            // Apply grid snapping if enabled
            if (this.snapToGrid) {
                newX = Math.round(newX / this.gridSize) * this.gridSize;
                newY = Math.round(newY / this.gridSize) * this.gridSize;
            }

            // Apply segment snapping if enabled
            if (this.snapToSegments) {
                const snapResult = this.findSnapPosition(this.draggingSegment, newX, newY);
                if (snapResult) {
                    newX = snapResult.x;
                    newY = snapResult.y;
                }
            }

            // Constrain to canvas boundaries - use the actual bounds
            const bounds = this.getSegmentBounds({
                ...this.draggingSegment,
                x: newX,
                y: newY
            });

            const segmentWidth = bounds.maxX - bounds.minX;
            const segmentHeight = bounds.maxY - bounds.minY;

            // Adjust newX and newY to keep the segment within canvas
            if (bounds.minX < 0) newX -= bounds.minX;
            if (bounds.maxX > canvas.width) newX -= (bounds.maxX - canvas.width);
            if (bounds.minY < 0) newY -= bounds.minY;
            if (bounds.maxY > canvas.height) newY -= (bounds.maxY - canvas.height);

            this.updateSegment(this.draggingSegment.id, {
                x: Math.round(newX),
                y: Math.round(newY)
            });
        }
    }

    getSegmentEndpoints(segment) {
        if (segment.type === 'straight') {
            return {
                start: { x: segment.x, y: segment.y + segment.width / 2 },
                end: { x: segment.x + segment.length, y: segment.y + segment.width / 2 }
            };
        } else if (segment.type === 'curve') {
            const radius = segment.radius;
            const direction = segment.direction;
            const isRightTurn = direction === 'right';

            if (isRightTurn) {
                // Right turn: start at bottom right, end at top center
                return {
                    start: {
                        x: segment.x + radius,
                        y: segment.y + segment.width / 2
                    },
                    end: {
                        x: segment.x + radius,
                        y: segment.y - radius + segment.width / 2
                    }
                };
            } else {
                // Left turn: start at bottom left, end at top center
                return {
                    start: {
                        x: segment.x,
                        y: segment.y + segment.width / 2
                    },
                    end: {
                        x: segment.x,
                        y: segment.y - radius + segment.width / 2
                    }
                };
            }
        } else if (segment.type === 'chicane') {
            const angle = segment.angle * Math.PI / 180;
            const offset = segment.length * 0.3;

            return {
                start: { x: segment.x, y: segment.y + segment.width / 2 },
                end: {
                    x: segment.x + segment.length * 0.7 + Math.cos(angle) * offset,
                    y: segment.y + Math.sin(angle) * offset + segment.width / 2
                }
            };
        }

        // Default for other types
        return {
            start: { x: segment.x, y: segment.y },
            end: { x: segment.x + segment.length, y: segment.y }
        };
    }

    // NEW: Check if two segments overlap geometrically
    segmentsOverlap(segment1, segment2) {
        // Get actual geometry polygons for both segments
        const poly1 = this.getSegmentPolygon(segment1);
        const poly2 = this.getSegmentPolygon(segment2);

        // Use Separating Axis Theorem for polygon collision
        return this.polygonsIntersect(poly1, poly2);
    }

    // NEW: Convert segment to polygon vertices
    getSegmentPolygon(segment) {
        if (segment.type === 'straight') {
            return this.getStraightPolygon(segment);
        } else if (segment.type === 'curve') {
            return this.getCurvePolygon(segment);
        } else if (segment.type === 'chicane') {
            return this.getChicanePolygon(segment);
        }
        return [];
    }

    // NEW: Straight segment polygon (rectangle with width)
    getStraightPolygon(segment) {
        return [
            { x: segment.x, y: segment.y },
            { x: segment.x + segment.length, y: segment.y },
            { x: segment.x + segment.length, y: segment.y + segment.width },
            { x: segment.x, y: segment.y + segment.width }
        ];
    }

    // NEW: Curve segment polygon (simplified as wedge shape)
    getCurvePolygon(segment) {
        const radius = segment.radius;
        const isRightTurn = segment.direction === 'right';
        const centerX = segment.x + (isRightTurn ? radius : 0);
        const centerY = segment.y;

        // Create polygon points for the curved track section
        const points = [];
        const steps = 8; // Number of points to approximate curve

        // Outer arc
        for (let i = 0; i <= steps; i++) {
            const angle = (i / steps) * (Math.PI / 2);
            if (isRightTurn) {
                // Right turn: clockwise from right to up
                const x = centerX + radius * Math.cos(-angle); // Negative angle for clockwise
                const y = centerY + radius * Math.sin(-angle);
                points.push({ x, y });
            } else {
                // Left turn: counterclockwise from left to up
                const x = centerX + radius * Math.cos(Math.PI + angle);
                const y = centerY + radius * Math.sin(Math.PI + angle);
                points.push({ x, y });
            }
        }

        // Inner arc
        for (let i = steps; i >= 0; i--) {
            const angle = (i / steps) * (Math.PI / 2);
            const innerRadius = Math.max(1, radius - segment.width);
            if (isRightTurn) {
                // Right turn: counterclockwise from up to right
                const x = centerX + innerRadius * Math.cos(-angle);
                const y = centerY + innerRadius * Math.sin(-angle);
                points.push({ x, y });
            } else {
                // Left turn: clockwise from up to left
                const x = centerX + innerRadius * Math.cos(Math.PI + angle);
                const y = centerY + innerRadius * Math.sin(Math.PI + angle);
                points.push({ x, y });
            }
        }

        return points;
    }

    // NEW: Chicane segment polygon
    getChicanePolygon(segment) {
        const angle = segment.angle * Math.PI / 180;
        const offset = segment.length * 0.3;

        return [
            { x: segment.x, y: segment.y },
            { x: segment.x + segment.length * 0.7, y: segment.y },
            {
                x: segment.x + segment.length * 0.7 + Math.cos(angle) * offset,
                y: segment.y + Math.sin(angle) * offset
            },
            {
                x: segment.x + Math.cos(angle) * offset,
                y: segment.y + Math.sin(angle) * offset + segment.width
            },
            { x: segment.x, y: segment.y + segment.width }
        ];
    }

    // NEW: Separating Axis Theorem implementation
    polygonsIntersect(polyA, polyB) {
        const polygons = [polyA, polyB];

        for (let i = 0; i < polygons.length; i++) {
            const polygon = polygons[i];

            for (let j = 0; j < polygon.length; j++) {
                const k = (j + 1) % polygon.length;
                const normal = {
                    x: polygon[k].y - polygon[j].y,
                    y: polygon[j].x - polygon[k].x
                };

                if (this.projectionsSeparate(normal, polyA, polyB)) {
                    return false; // Found a separating axis
                }
            }
        }

        return true; // No separating axis found, polygons intersect
    }

    // NEW: Project polygons onto axis and check for separation
    projectionsSeparate(axis, polyA, polyB) {
        let minA = Infinity, maxA = -Infinity;
        let minB = Infinity, maxB = -Infinity;

        // Project polyA
        for (const point of polyA) {
            const projection = axis.x * point.x + axis.y * point.y;
            minA = Math.min(minA, projection);
            maxA = Math.max(maxA, projection);
        }

        // Project polyB
        for (const point of polyB) {
            const projection = axis.x * point.x + axis.y * point.y;
            minB = Math.min(minB, projection);
            maxB = Math.max(maxB, projection);
        }

        return maxA < minB || maxB < minA;
    }

    findSnapPosition(draggingSegment, targetX, targetY) {
        if (!this.snapToSegments) return null;

        // Create a temporary segment at the target position
        const tempSegment = {
            ...draggingSegment,
            x: targetX,
            y: targetY
        };

        // Check if this position would cause overlap with any other segment
        for (const segment of this.segments) {
            if (segment.id === draggingSegment.id) continue;

            // Check if segments would overlap at this position
            if (this.segmentsOverlap(tempSegment, segment)) {
                return null; // Don't allow snapping if it causes overlap
            }
        }

        // Continue with existing snapping logic...
        return this.findSnapPositionWithoutOverlap(draggingSegment, targetX, targetY);
    }

    // New method to find snap position
    findSnapPositionWithoutOverlap(draggingSegment, targetX, targetY) {
        if (!this.snapToSegments) return null;

        const draggingEndpoints = this.getSegmentEndpoints(draggingSegment);

        let closestSnap = null;
        let minDistance = Infinity;
        let snapOffset = { x: 0, y: 0 };
        let snapType = null; // 'start' or 'end'
        let targetEndpoint = null; // 'start' or 'end' of dragging segment

        // Check all other segments for endpoint snapping
        this.segments.forEach(segment => {
            if (segment.id === draggingSegment.id) return;

            const endpoints = this.getSegmentEndpoints(segment);

            // Check dragging segment's start vs other segment's start/end
            const distStartStart = Math.sqrt(
                Math.pow(draggingEndpoints.start.x - endpoints.start.x, 2) +
                Math.pow(draggingEndpoints.start.y - endpoints.start.y, 2) // Changed from subtraction to addition
            );

            const distStartEnd = Math.sqrt(
                Math.pow(draggingEndpoints.start.x - endpoints.end.x, 2) +
                Math.pow(draggingEndpoints.start.y - endpoints.end.y, 2)
            );

            // Check dragging segment's end vs other segment's start/end
            const distEndStart = Math.sqrt(
                Math.pow(draggingEndpoints.end.x - endpoints.start.x, 2) +
                Math.pow(draggingEndpoints.end.y - endpoints.start.y, 2)
            );

            const distEndEnd = Math.sqrt(
                Math.pow(draggingEndpoints.end.x - endpoints.end.x, 2) +
                Math.pow(draggingEndpoints.end.y - endpoints.end.y, 2)
            );

            // Find the closest endpoint pair
            const distances = [
                {
                    distance: distStartStart, type: 'start-start', offset: {
                        x: endpoints.start.x - draggingEndpoints.start.x,
                        y: endpoints.start.y - draggingEndpoints.start.y
                    }
                },
                {
                    distance: distStartEnd, type: 'start-end', offset: {
                        x: endpoints.end.x - draggingEndpoints.start.x,
                        y: endpoints.end.y - draggingEndpoints.start.y
                    }
                },
                {
                    distance: distEndStart, type: 'end-start', offset: {
                        x: endpoints.start.x - draggingEndpoints.end.x,
                        y: endpoints.start.y - draggingEndpoints.end.y
                    }
                },
                {
                    distance: distEndEnd, type: 'end-end', offset: {
                        x: endpoints.end.x - draggingEndpoints.end.x,
                        y: endpoints.end.y - draggingEndpoints.end.y
                    }
                }
            ];

            distances.forEach(snap => {
                if (snap.distance < minDistance && snap.distance <= SNAP_CONFIG.SNAP_DISTANCE) {
                    minDistance = snap.distance;
                    closestSnap = segment;
                    snapOffset = snap.offset;
                    snapType = snap.type;

                    // Determine which endpoint of dragging segment is being snapped
                    if (snap.type.includes('start')) {
                        targetEndpoint = 'start';
                    } else {
                        targetEndpoint = 'end';
                    }
                }
            });
        });

        if (closestSnap && minDistance <= SNAP_CONFIG.SNAP_DISTANCE) {
            // Store snapping information
            this.snappedPairs.set(draggingSegment.id, {
                segmentId: closestSnap.id,
                snapType: snapType,
                draggingEndpoint: targetEndpoint
            });

            // Return adjusted position
            return {
                x: targetX + snapOffset.x,
                y: targetY + snapOffset.y
            };
        }

        return null;
    }

    // New method to check and apply snapping when adding segments
    checkAndApplySnapping(newSegment) {
        if (!this.snapToSegments) return;

        // Check for overlaps before applying any snap
        for (const segment of this.segments) {
            if (segment.id === newSegment.id) continue;

            if (this.segmentsOverlap(newSegment, segment)) {
                // If overlap exists, don't apply snapping
                return;
            }
        }

        const newEndpoints = this.getSegmentEndpoints(newSegment);

        let closestSnap = null;
        let minDistance = Infinity;
        let snapOffset = { x: 0, y: 0 };
        let snapType = null;

        this.segments.forEach(segment => {
            if (segment.id === newSegment.id) return;

            const endpoints = this.getSegmentEndpoints(segment);

            // Check all endpoint combinations
            const distStartStart = Math.sqrt(
                Math.pow(newEndpoints.start.x - endpoints.start.x, 2) +
                Math.pow(newEndpoints.start.y - endpoints.start.y, 2)
            );

            const distStartEnd = Math.sqrt(
                Math.pow(newEndpoints.start.x - endpoints.end.x, 2) +
                Math.pow(newEndpoints.start.y - endpoints.end.y, 2)
            );

            const distEndStart = Math.sqrt(
                Math.pow(newEndpoints.end.x - endpoints.start.x, 2) +
                Math.pow(newEndpoints.end.y - endpoints.start.y, 2)
            );

            const distEndEnd = Math.sqrt(
                Math.pow(newEndpoints.end.x - endpoints.end.x, 2) +
                Math.pow(newEndpoints.end.y - endpoints.end.y, 2)
            );

            const distances = [
                {
                    distance: distStartStart, type: 'start-start', offset: {
                        x: endpoints.start.x - newEndpoints.start.x,
                        y: endpoints.start.y - newEndpoints.start.y
                    }
                },
                {
                    distance: distStartEnd, type: 'start-end', offset: {
                        x: endpoints.end.x - newEndpoints.start.x,
                        y: endpoints.end.y - newEndpoints.start.y
                    }
                },
                {
                    distance: distEndStart, type: 'end-start', offset: {
                        x: endpoints.start.x - newEndpoints.end.x,
                        y: endpoints.start.y - newEndpoints.end.y
                    }
                },
                {
                    distance: distEndEnd, type: 'end-end', offset: {
                        x: endpoints.end.x - newEndpoints.end.x,
                        y: endpoints.end.y - newEndpoints.end.y
                    }
                }
            ];

            distances.forEach(snap => {
                if (snap.distance < minDistance && snap.distance <= SNAP_CONFIG.SNAP_DISTANCE) {
                    minDistance = snap.distance;
                    closestSnap = segment;
                    snapOffset = snap.offset;
                    snapType = snap.type;
                }
            });
        });

        if (closestSnap && minDistance <= SNAP_CONFIG.SNAP_DISTANCE) {
            // Update segment position to snap
            newSegment.x += snapOffset.x;
            newSegment.y += snapOffset.y;

            // Record the snap pair
            this.snappedPairs.set(newSegment.id, {
                segmentId: closestSnap.id,
                snapType: snapType
            });
        }
    }

    // New method to check if segments should separate
    checkSnapDistance(segment1, segment2) {
        const endpoints1 = this.getSegmentEndpoints(segment1);
        const endpoints2 = this.getSegmentEndpoints(segment2);

        // Get the snapped endpoints based on snap type
        const snapInfo = this.snappedPairs.get(segment1.id);
        if (!snapInfo) return;

        let point1, point2;

        if (snapInfo.snapType === 'start-start') {
            point1 = endpoints1.start;
            point2 = endpoints2.start;
        } else if (snapInfo.snapType === 'start-end') {
            point1 = endpoints1.start;
            point2 = endpoints2.end;
        } else if (snapInfo.snapType === 'end-start') {
            point1 = endpoints1.end;
            point2 = endpoints2.start;
        } else if (snapInfo.snapType === 'end-end') {
            point1 = endpoints1.end;
            point2 = endpoints2.end;
        } else {
            return; // No valid snap type
        }

        // Calculate distance between snapped endpoints
        const distance = Math.sqrt(
            Math.pow(point1.x - point2.x, 2) +
            Math.pow(point1.y - point2.y, 2)
        );

        // If distance exceeds separation threshold, remove snap
        if (distance > SNAP_CONFIG.SEPARATE_DISTANCE) {
            // Remove snap connection
            this.snappedPairs.delete(segment1.id);

            // Also check if segment2 has a snap to segment1 and remove it
            const snapInfo2 = this.snappedPairs.get(segment2.id);
            if (snapInfo2 && snapInfo2.segmentId === segment1.id) {
                this.snappedPairs.delete(segment2.id);
            }

            // Force UI update
            this.updateUI();
        }
    }

    // New method to get snapped segment for a given segment
    getSnappedSegment(segmentId) {
        const snappedId = this.snappedPairs.get(segmentId);
        if (snappedId) {
            return this.segments.find(s => s.id === snappedId);
        }
        return null;
    }

    endDrag() {
        if (this.draggingSegment) {
            this.draggingSegment = null;
            this.dragOffset = { x: 0, y: 0 };
            this.saveToHistory();
        }
    }

    toggleGridSnap() {
        this.snapToGrid = !this.snapToGrid;

        // When enabling grid snap, disable segment snap
        if (this.snapToGrid) {
            this.snapToSegments = false;
        }

        this.updateUI();
    }

    toggleSegmentSnap() {
        this.snapToSegments = !this.snapToSegments;

        // When enabling segment snap, disable grid snap
        if (this.snapToSegments) {
            this.snapToGrid = false;
        }

        this.updateUI();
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
                <p>${type.id === 'curve' ? '90° turn' : 'Drag to canvas'}</p>
            </div>
        `;

        div.draggable = true;
        div.addEventListener('dragstart', (e) => {
            e.dataTransfer.setData('segment-type', type.id);
            e.dataTransfer.setData('text/plain', type.name);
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
        let html = '<div class="properties-header"><h4>' + type.name + '</h4></div>';

        // Common properties for all segments
        html += `
            <div class="form-group">
                <label>Length (m)</label>
                <input type="number" id="prop-length" value="${segment.length}" 
                       min="${type.minLength || 10}" max="${type.maxLength || 200}" step="1">
            </div>
            <div class="form-group">
                <label>Width (m)</label>
                <input type="number" id="prop-width" value="${segment.width}" min="5" max="20" step="1">
            </div>
        `;

        if (segment.type === 'curve') {
            html += `
                <div class="form-group">
                    <label>Radius (m)</label>
                    <input type="number" id="prop-radius" value="${segment.radius}" 
                           min="${type.minRadius}" max="${type.maxRadius}" step="1">
                    <div class="info-text">Arc length: ${Math.round(Math.PI * segment.radius * 90 / 180)}m</div>
                </div>
                <div class="form-group">
                    <label>Direction</label>
                    <select id="prop-direction">
                        <option value="right" ${segment.direction === 'right' ? 'selected' : ''}>Right Turn</option>
                        <option value="left" ${segment.direction === 'left' ? 'selected' : ''}>Left Turn</option>
                    </select>
                </div>
                <div class="form-group">
                    <label>Angle</label>
                    <input type="number" id="prop-angle" value="${segment.angle}" min="90" max="90" step="5" readonly>
                    <div class="info-text">Fixed 90° turn</div>
                </div>
            `;
        } else if (segment.type === 'chicane') {
            html += `
                <div class="form-group">
                    <label>Angle (°)</label>
                    <input type="number" id="prop-angle" value="${segment.angle}" 
                           min="${type.minAngle}" max="${type.maxAngle}" step="1">
                </div>
            `;
        }

        form.innerHTML = html;

        // Add event listeners for property controls
        ['length', 'width', 'radius', 'angle', 'direction'].forEach(prop => {
            const input = document.getElementById(`prop-${prop}`);
            if (input) {
                input.addEventListener('change', (e) => {
                    const value = prop === 'direction' ? e.target.value : parseFloat(e.target.value);
                    if (!isNaN(value) || prop === 'direction') {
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

        // Draw turn indicators for curves
        segments.forEach(segment => {
            if (segment.type === 'curve') {
                this.drawTurnIndicator(segment);
            }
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

        // Draw finer grid for snapping
        this.ctx.strokeStyle = '#ddd';
        this.ctx.lineWidth = 0.5;
        for (let x = 0; x <= this.canvas.width; x += 10) {
            this.ctx.beginPath();
            this.ctx.moveTo(x, 0);
            this.ctx.lineTo(x, this.canvas.height);
            this.ctx.stroke();
        }
        for (let y = 0; y <= this.canvas.height; y += 10) {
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
            this.drawStraight(segment);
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

    static drawStraight(segment) {
        this.ctx.fillRect(0, 0, segment.length, segment.width);
        this.ctx.strokeRect(0, 0, segment.length, segment.width);

        // Draw center line
        this.ctx.beginPath();
        this.ctx.strokeStyle = '#FFFFFF';
        this.ctx.lineWidth = 2;
        this.ctx.moveTo(0, segment.width / 2);
        this.ctx.lineTo(segment.length, segment.width / 2);
        this.ctx.stroke();
    }

    static drawCurve(segment) {
        const angle = segment.angle * Math.PI / 180;
        const radius = segment.radius;
        const direction = segment.direction;
        const isRightTurn = direction === 'right';

        // Draw the 90° curve
        this.ctx.beginPath();

        // For right turn: from 0 to π/2 (90° clockwise)
        // For left turn: from π to π/2 (90° counterclockwise)
        if (isRightTurn) {
            // Right turn: clockwise arc
            this.ctx.arc(
                radius,  // center x
                0,       // center y
                radius,
                0,       // start angle (0° = right)
                Math.PI / 2,  // end angle (90° = up)
                false    // clockwise
            );
        } else {
            // Left turn: counterclockwise arc
            this.ctx.arc(
                0,       // center x
                0,       // center y
                radius,
                Math.PI, // start angle (180° = left)
                Math.PI / 2,  // end angle (90° = up)
                true     // counterclockwise
            );
        }

        // Inner arc (for track width)
        const innerRadius = radius - segment.width;
        if (innerRadius > 0) {
            if (isRightTurn) {
                // Connect to inner arc for right turn
                this.ctx.lineTo(
                    radius + innerRadius * Math.cos(Math.PI / 2),
                    innerRadius * Math.sin(Math.PI / 2)
                );

                // Inner arc for right turn (counterclockwise)
                this.ctx.arc(
                    radius,
                    0,
                    innerRadius,
                    Math.PI / 2,  // start angle (90° = up)
                    0,            // end angle (0° = right)
                    true          // counterclockwise
                );
            } else {
                // Connect to inner arc for left turn
                this.ctx.lineTo(
                    innerRadius * Math.cos(Math.PI / 2),
                    innerRadius * Math.sin(Math.PI / 2)
                );

                // Inner arc for left turn (clockwise)
                this.ctx.arc(
                    0,
                    0,
                    innerRadius,
                    Math.PI / 2,  // start angle (90° = up)
                    Math.PI,      // end angle (180° = left)
                    false         // clockwise
                );
            }
        }

        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Draw center line
        this.ctx.beginPath();
        this.ctx.strokeStyle = '#FFFFFF';
        this.ctx.lineWidth = 2;
        const centerRadius = radius - segment.width / 2;

        if (isRightTurn) {
            // Center line for right turn
            this.ctx.arc(
                radius,
                0,
                centerRadius,
                0,       // start angle
                Math.PI / 2,  // end angle
                false    // clockwise
            );
        } else {
            // Center line for left turn
            this.ctx.arc(
                0,
                0,
                centerRadius,
                Math.PI, // start angle
                Math.PI / 2,  // end angle
                true     // counterclockwise
            );
        }
        this.ctx.stroke();
    }

    static drawTurnIndicator(segment) {
        const radius = segment.radius;
        const direction = segment.direction;
        const isRightTurn = direction === 'right';

        this.ctx.save();
        this.ctx.translate(segment.x, segment.y);

        // Draw turn direction indicator
        this.ctx.fillStyle = '#FF0000';
        this.ctx.font = 'bold 16px Arial';

        // Position at the middle of the curve
        const midAngle = Math.PI / 4; // 45° for 90° curve
        const indicatorX = isRightTurn ? radius + (radius - segment.width / 2) * Math.cos(midAngle)
            : (radius - segment.width / 2) * Math.cos(midAngle + Math.PI);
        const indicatorY = (radius - segment.width / 2) * Math.sin(midAngle);

        this.ctx.fillText(direction === 'right' ? '→' : '←', indicatorX - 8, indicatorY + 8);

        this.ctx.restore();
    }

    static drawChicane(segment) {
        const angle = segment.angle * Math.PI / 180;
        const offset = segment.length * 0.3;
        const width = segment.width;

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
            Math.sin(angle) * offset + width
        );
        this.ctx.lineTo(
            segment.length * 0.7 + Math.cos(angle) * offset,
            Math.sin(angle) * offset + width
        );
        this.ctx.lineTo(segment.length * 0.7, width);
        this.ctx.lineTo(0, width);
        this.ctx.closePath();
        this.ctx.fill();
        this.ctx.stroke();

        // Draw center line
        this.ctx.beginPath();
        this.ctx.strokeStyle = '#FFFFFF';
        this.ctx.lineWidth = 2;

        // Simplified center line for chicane
        this.ctx.moveTo(segment.length * 0.35, width / 2);
        this.ctx.lineTo(segment.length * 0.7 + Math.cos(angle) * offset * 0.5,
            Math.sin(angle) * offset * 0.5 + width / 2);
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

function updateSnapToggle(snapToSegments) {
    const toggleBtn = document.getElementById('toggle-snap');
    if (toggleBtn) {
        toggleBtn.textContent = snapToSegments ? 'Segment Snap: ON' : 'Segment Snap: OFF';
        toggleBtn.classList.toggle('btn-active', snapToSegments);
        // Disable the other toggle visually when this is active
        const gridToggleBtn = document.getElementById('toggle-grid');
        if (gridToggleBtn && snapToSegments) {
            gridToggleBtn.classList.remove('btn-active');
        }
    }
}

function updateDistanceDisplay(distance) {
    const distanceBtn = document.getElementById('calculate-distance');
    if (distanceBtn) {
        distanceBtn.textContent = `Distance: ${distance}m`;
    }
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
        if (segment.type === 'curve') {
            display.textContent = `${type.name} (${segment.radius}m radius, ${segment.direction} turn)`;
        } else {
            display.textContent = `${type.name} (${segment.length}m)`;
        }
    } else {
        display.textContent = 'None';
    }
}

function updateDeleteButton(segment) {
    document.getElementById('delete-selected').disabled = !segment;
}

function updateGridToggle(snapToGrid) {
    const toggleBtn = document.getElementById('toggle-grid');
    if (toggleBtn) {
        toggleBtn.textContent = snapToGrid ? 'Grid Snap: ON' : 'Grid Snap: OFF';
        toggleBtn.classList.toggle('btn-active', snapToGrid);
        // Disable the other toggle visually when this is active
        const snapToggleBtn = document.getElementById('toggle-snap');
        if (snapToggleBtn && snapToGrid) {
            snapToggleBtn.classList.remove('btn-active');
        }
    }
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
        canvas.classList.add('drop-active');
    });

    canvas.addEventListener('dragleave', () => {
        canvas.classList.remove('drop-active');
    });

    canvas.addEventListener('drop', (e) => {
        e.preventDefault();
        canvas.classList.remove('drop-active');
        const typeId = e.dataTransfer.getData('segment-type');
        const type = SEGMENT_TYPES[typeId];

        if (type) {
            const rect = canvas.getBoundingClientRect();
            let x = e.clientX - rect.left - type.defaultLength / 2;
            let y = e.clientY - rect.top - type.defaultWidth / 2;

            // Apply grid snapping if enabled
            if (state.snapToGrid) {
                x = Math.round(x / state.gridSize) * state.gridSize;
                y = Math.round(y / state.gridSize) * state.gridSize;
            }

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
                segment.angle = type.defaultAngle;
                segment.direction = type.defaultDirection;
                // Calculate actual length for curve
                segment.length = Math.round(Math.PI * segment.radius * segment.angle / 180);
            } else if (type.id === 'chicane') {
                segment.angle = type.defaultAngle;
            }

            state.addSegment(segment);
            state.selectSegment(segment.id);
        }
    });

    // Canvas interaction handlers
    canvas.addEventListener('mousedown', (e) => {
        const rect = canvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // Find clicked segment
        const clickedSegment = state.segments.find(segment => {
            const bounds = state.getSegmentBounds(segment);
            return x >= bounds.minX &&
                x <= bounds.maxX &&
                y >= bounds.minY &&
                y <= bounds.maxY;
        });

        if (clickedSegment) {
            state.startDrag(clickedSegment.id, e.clientX, e.clientY);
            e.preventDefault();
        } else {
            state.selectSegment(null);
        }
    });

    document.getElementById('toggle-snap').addEventListener('click', () => state.toggleSegmentSnap());

    document.getElementById('calculate-distance').addEventListener('click', () => {
        const distance = state.calculateTotalDistance();
        alert(`Total track distance: ${distance} meters`);
        updateDistanceDisplay(distance);
    });

    canvas.addEventListener('mousemove', (e) => {
        if (state.draggingSegment) {
            state.updateDrag(e.clientX, e.clientY);
            canvas.style.cursor = 'grabbing';
        } else {
            const rect = canvas.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;

            const hoveredSegment = state.segments.find(segment => {
                const bounds = state.getSegmentBounds(segment);
                return x >= bounds.minX &&
                    x <= bounds.maxX &&
                    y >= bounds.minY &&
                    y <= bounds.maxY;
            });

            canvas.style.cursor = hoveredSegment ? 'grab' : 'default';
        }
    });

    canvas.addEventListener('mouseup', () => {
        if (state.draggingSegment) {
            state.endDrag();
            canvas.style.cursor = 'default';
        }
    });

    canvas.addEventListener('mouseleave', () => {
        if (state.draggingSegment) {
            state.endDrag();
            canvas.style.cursor = 'default';
        }
    });

    // Touch events for mobile
    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        if (e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const x = touch.clientX - rect.left;
            const y = touch.clientY - rect.top;

            const clickedSegment = state.segments.find(segment => {
                const bounds = state.getSegmentBounds(segment);
                return x >= bounds.minX &&
                    x <= bounds.maxX &&
                    y >= bounds.minY &&
                    y <= bounds.maxY;
            });

            if (clickedSegment) {
                state.startDrag(clickedSegment.id, touch.clientX, touch.clientY);
            } else {
                state.selectSegment(null);
            }
        }
    });

    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if (e.touches.length === 1 && state.draggingSegment) {
            const touch = e.touches[0];
            state.updateDrag(touch.clientX, touch.clientY);
        }
    });

    canvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        if (state.draggingSegment) {
            state.endDrag();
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

    // Add grid toggle button
    const gridToggleBtn = document.getElementById('toggle-grid');
    gridToggleBtn.addEventListener('click', () => state.toggleGridSnap());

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