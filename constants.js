// Constants and Configuration
export const SEGMENT_TYPES = {
    straight: {
        id: 'straight',
        name: 'Straight',
        defaultLength: 100,
        defaultWidth: 10,
        color: '#4CAF50',
        materialCostPerMeter: 150,
        laborCostPerMeter: 50,
        minLength: 20,
        maxLength: 200
    },
    curve: {
        id: 'curve',
        name: '90° Curve',
        defaultLength: 50,
        defaultWidth: 10,
        defaultRadius: 25,
        defaultAngle: 90, // Fixed 90° angle
        defaultDirection: 'right',
        color: '#2196F3',
        materialCostPerMeter: 200,
        laborCostPerMeter: 75,
        minRadius: 10,
        maxRadius: 100
    },
    chicane: {
        id: 'chicane',
        name: 'Chicane',
        defaultLength: 60,
        defaultWidth: 12,
        defaultAngle: 30,
        color: '#FF9800',
        materialCostPerMeter: 180,
        laborCostPerMeter: 65,
        minAngle: 10,
        maxAngle: 60
    }
};

export const SNAP_CONFIG = {
    SNAP_DISTANCE: 50, // pixels for snapping
    SEPARATE_DISTANCE: 50, // pixels for separation
    SNAP_COLOR: '#FF9800',
    SNAP_LINE_WIDTH: 3
};

// Utility function
export function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}