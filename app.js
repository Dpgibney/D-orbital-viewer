const state = {
    geometry: 'octahedral',
    metalFactor: 1.0,
    selectedOrbital: 'dxy',
    metalName: 'Ti³⁺',
    ligandFactors: [],
    size: document.getElementById('orbital-size').defaultValue,
    plot: null,
    ligandVisibility: true,
    metalVisibility: true,
    axisVisibility: true,
    orbitalVisibility: true,
};

const ligandData = [
    { name: 'I⁻ (Weak)', factor: 0.5, color: '#fca5a5' },
    { name: 'F⁻', factor: 0.8, color: '#fcd34d' },
    { name: 'H₂O (Med)', factor: 1.2, color: '#93c5fd' },
    { name: 'NH₃ (Strong)', factor: 1.5, color: '#a78bfa' },
    { name: 'CN⁻ (V.Strong)', factor: 2.0, color: '#4ade80' }
];

const geometries = {
    octahedral: {
        coords: [[2,0,0], [-2,0,0], [0,2,0], [0,-2,0], [0,0,2], [0,0,-2]],
        names: ['+X', '-X', '+Y', '-Y', '+Z (Axial)', '-Z (Axial)']
    },
    tetrahedral: {
        coords: [[1.5, 1.5, 1.5], [-1.5, -1.5, 1.5], [-1.5, 1.5, -1.5], [1.5, -1.5, -1.5]],
        names: ['Corner 1', 'Corner 2', 'Corner 3', 'Corner 4']
    },
    squareplanar: {
        coords: [[2,0,0], [-2,0,0], [0,2,0], [0,-2,0]],
        names: ['+X', '-X', '+Y', '-Y']
    },
    trigonalbipyramidal: {
        coords: [[0, 0, 2], [0, 0, -2], [1.732, 0, 0], [-0.866, 1.5, 0], [-0.866, -1.5, 0]],
        names: ['+Z (Axial)', '-Z (Axial)', 'Eq 1', 'Eq 2', 'Eq 3']
    },
    pentagonalbipyramidal: {
        coords: [[0, 0, 2], [0, 0, -2], [2, 0, 0], [0.618, 1.9, 0], [-1.618, 1.17, 0], [-1.618, -1.17, 0], [0.618, -1.9, 0]],
        names: ['+Z (Axial)', '-Z (Axial)', 'Eq 1', 'Eq 2', 'Eq 3', 'Eq 4', 'Eq 5']
    }
};

const orbitals = ['dz²', 'dx²-y²', 'dxy', 'dxz', 'dyz'];
const DEGENERATE_TOLERANCE = 0.05;

// --- PHYSICS HELPERS ---
function getSpherical(x, y, z) {
    const r = Math.sqrt(x*x + y*y + z*z);
    const theta = Math.acos(z/r);
    const phi = Math.atan2(y, x);
    return { r, theta, phi };
}

function calculateOverlap(orbital, theta, phi) {
    const cosT = Math.cos(theta); const sinT = Math.sin(theta);
    const cosP = Math.cos(phi); const sinP = Math.sin(phi);
    const cos2P = Math.cos(2*phi); const sin2P = Math.sin(2*phi);

    switch(orbital) {
        case 'dz²': return Math.pow(0.5 * (3 * cosT*cosT - 1), 2);
        case 'dx²-y²': return Math.pow((Math.sqrt(3)/2) * sinT*sinT * cos2P, 2);
        case 'dxy': return Math.pow((Math.sqrt(3)/2) * sinT*sinT * sin2P, 2);
        case 'dxz': return Math.pow(Math.sqrt(3) * sinT * cosT * cosP, 2);
        case 'dyz': return Math.pow(Math.sqrt(3) * sinT * cosT * sinP, 2);
        default: return 0;
    }
}

function calculateOrbitalEnergies() {
    const geom = geometries[state.geometry];
    const energies = { 'dz²':0, 'dx²-y²':0, 'dxy':0, 'dxz':0, 'dyz':0 };

    geom.coords.forEach((coord, index) => {
        const ligandStrength = state.ligandFactors[index];
        const { theta, phi } = getSpherical(coord[0], coord[1], coord[2]);
        orbitals.forEach(orb => {
            energies[orb] += ligandStrength * calculateOverlap(orb, theta, phi) * 3 * state.metalFactor;
        });
    });

    let totalE = 0;
    orbitals.forEach(orb => totalE += energies[orb]);
    const barycenter = totalE / 5;
    const finalEnergies = {};
    orbitals.forEach(orb => finalEnergies[orb] = energies[orb] - barycenter);
    return finalEnergies;
}

// --- 3D RENDERING ---

// Helper: Generate Axes Lines and Labels
function generateAxes() {
    const axisColor = '#94a3b8'; // Light slate for visibility on black
    const range = 2.0;
    const textOffset = 2.2; // Offset just outside range for labels

    return [
        // X Axis
        { x: [-range, range], y: [0, 0], z: [0, 0], mode: 'lines', line: {color: axisColor, width: 4}, type: 'scatter3d', hoverinfo: 'none', showlegend: false },
        // Y Axis
        { x: [0, 0], y: [-range, range], z: [0, 0], mode: 'lines', line: {color: axisColor, width: 4}, type: 'scatter3d', hoverinfo: 'none', showlegend: false },
        // Z Axis
        { x: [0, 0], y: [0, 0], z: [-range, range], mode: 'lines', line: {color: axisColor, width: 4}, type: 'scatter3d', hoverinfo: 'none', showlegend: false },

        // Axis Labels (X, Y, Z)
        {
            x: [textOffset, 0, 0],
            y: [0, textOffset, 0],
            z: [0, 0, textOffset],
            mode: 'text',
            text: ['X', 'Y', 'Z'],
            textfont: { size: 24, color: '#ffffff', family: 'Inter, sans-serif', weight: 'bold' },
            type: 'scatter3d',
            hoverinfo: 'none',
            showlegend: false
        }
    ];
}

// Helper: Used to Generate metal center and Ligand surfaces
function generateSphericalSurface(cx, cy, cz, radius, color, name) {
    const resolution = 30;
    const x = [], y = [], z = [], colors = [];

    for (let i = 0; i < resolution; i++) {
        const theta = (i / (resolution - 1)) * Math.PI;
        const rowX = [], rowY = [], rowZ = [], rowC = [];
        for (let j = 0; j < resolution*2; j++) {
            const phi = (j / (resolution*2 - 1)) * 2 * Math.PI;
            const sinT = Math.sin(theta); const cosT = Math.cos(theta);
            const sinP = Math.sin(phi); const cosP = Math.cos(phi);

            rowX.push(cx + radius * sinT * cosP);
            rowY.push(cy + radius * sinT * sinP);
            rowZ.push(cz + radius * cosT);
            rowC.push(1);
        }
        x.push(rowX); y.push(rowY); z.push(rowZ); colors.push(rowC);
    }

    return {
        type: 'surface',
        x: x, y: y, z: z,
        surfacecolor: colors,
        colorscale: [[0, color], [1, color]],
        showscale: false,
        opacity: 1.0,
        hoverinfo: 'text',
        text: Array(resolution).fill(Array(resolution).fill(name)),
        contours: { x: {highlight: false}, y: {highlight: false}, z: {highlight: false} },
        showlegend: false
    };
}



function generateOrbitalTraces(type) {
    const size = 36; // Resolution of the grid
    const range = 2.8;
    const step = (range * 2) / (size - 1);

    const x = [], y = [], z = [], v = [];

    // 1. Generate the 3D grid and compute wavefunction values
    for (let i = 0; i < size; i++) {
        for (let j = 0; j < size; j++) {
            for (let k = 0; k < size; k++) {
                const px = -range + i * step;
                const py = -range + j * step;
                const pz = -range + k * step;

                const r2 = px*px + py*py + pz*pz;
                const r = Math.sqrt(r2);

                // Angular wavefunctions (Cartesian forms)
                let angular = 0;
                if (type === 'dz²') angular = (3*pz*pz - r2) / (r2);
                else if (type === 'dx²-y²') angular = (px*px - py*py) / (r2);
                else if (type === 'dxy') angular = (px * py) / (r2);
                else if (type === 'dxz') angular = (px * pz) / (r2);
                else if (type === 'dyz') angular = (py * pz) / (r2);

                // Simple radial decay for visualization
                    function radial_(r) {
                        //Set bohr radii to 1
                        let Z = 8;
                        let a0 = 0.529
                        let sigma = 2/3 * Z * r / a0
                        let coeff = 1 / ( 9 * Math.sqrt(30)) * Math.pow(Z/a0,3/2)
                        return r * r * Math.pow(coeff * sigma * sigma * Math.exp(-sigma/2),2)
                    }
                const radial = radial_(r);

                x.push(px);
                y.push(py);
                z.push(pz);
                v.push(angular * radial);
            }
        }
    }

    // 2. Create the Isosurface Trace
    // We use a specific value (e.g., 0.1 and -0.1) to define the "shell"
    // Scaling factor from the UI slider
    const isoValue = (100000 - state.size) / 100000;

    return [{
        type: 'isosurface',
        x: x, y: y, z: z, value: v,
        isomin: -isoValue,
        isomax: isoValue,
        surface: { fill: 1.0, count: 2 }, // Renders two surfaces: min and max
        colorscale: [
            [0, '#ef4444'],   // Negative phase (Red)
            [0.45, '#ef4444'],
            [0.5, '#ffffff'], // Midpoint
            [0.55, '#6366f1'],
            [1, '#6366f1']    // Positive phase (Indigo)
        ],
        showscale: false,
        caps: { x: {show: false}, y: {show: false}, z: {show: false} },
        opacity: 0.6,
        hoverinfo: 'none'
    }];
}

function render3D() {
    const layout = {
        margin: {t:0, b:0, l:0, r:0},
        paper_bgcolor: 'rgba(0,0,0,0)',
        plot_bgcolor: 'rgba(0,0,0,0)',
        scene: {
            xaxis: {visible: false, range: [-4, 4]}, // Increased range to see labels
            yaxis: {visible: false, range: [-4, 4]},
            zaxis: {visible: false, range: [-4, 4]},
            aspectmode: 'cube',
            camera: { eye: {x: 0.7, y: 0.7, z: 0.7} }
        },
        showlegend: false,
        uirevision: 'constant_camera_state',

    };

    const geom = geometries[state.geometry];
    const traces = [];

    // Add Axes and Labels
    if (state.axisVisibility) {
        traces.push(...generateAxes());
    }

    // Add Orbital
    let orbTraces = null;
    if (state.orbitalVisibility) {
        orbTraces = generateOrbitalTraces(state.selectedOrbital);
        traces.push(...orbTraces);
    };

    // Add Ligands
    geom.coords.forEach((c, i) => {
        const factor = state.ligandFactors[i];
        const lData = ligandData.find(l => l.factor === factor) || ligandData[2];
        const name = `${geom.names[i]}: ${lData.name}`;
        if (state.ligandVisibility) {
            traces.push(generateSphericalSurface(c[0], c[1], c[2], 0.4, lData.color, name));
        }
    });

    // Add the metal center
    if (state.metalVisibility) {
        traces.push(generateSphericalSurface(0, 0, 0, 0.5, '#64748b', state.metalName));
    }

    // Create/Update Orbital Figure
    if (state.plot === null){
        state.plot = Plotly.newPlot('orbital-viz', traces, layout, {displayModeBar: true, responsive: true});
    } else {
        Plotly.react('orbital-viz', traces, document.getElementById('orbital-viz').layout, {displayModeBar: true, responsive: true});
        //Plotly.restyle('orbital-viz', orbitalUpdate, 4);
    }
}

// --- CHARTS & UI ---
function renderEnergyDiagram() {
    const energies = calculateOrbitalEnergies();
    const sortedOrbs = Object.entries(energies).sort((a,b) => a[1] - b[1]);

    const levels = [];
    let currentLevel = { energy: sortedOrbs[0][1], orbs: [sortedOrbs[0][0]] };
    for(let i=1; i<sortedOrbs.length; i++) {
        if(Math.abs(sortedOrbs[i][1] - currentLevel.energy) < DEGENERATE_TOLERANCE) {
            currentLevel.orbs.push(sortedOrbs[i][0]);
        } else {
            levels.push(currentLevel);
            currentLevel = { energy: sortedOrbs[i][1], orbs: [sortedOrbs[i][0]] };
        }
    }
    levels.push(currentLevel);

    const traces = [];
    const xCenter = 1, width = 0.6;

    // DYNAMIC SCALING FOR LABELS
    const minE = sortedOrbs[0][1];
    const maxE = sortedOrbs[sortedOrbs.length-1][1];
    const totalRange = Math.max(maxE - minE, 0.5);
    const labelSpacing = totalRange * 0.08;

    levels.forEach(level => {
        level.orbs.forEach((orbName, idx) => {
            const yPos = level.energy;
            traces.push({
                x: [xCenter - width/2, xCenter + width/2], y: [yPos, yPos],
                mode: 'lines', line: {color: '#4f46e5', width: 4}, hoverinfo: 'none'
            });

            const textOffset = (idx - (level.orbs.length-1)/2) * labelSpacing;
            //let labelText = orbName.replace(/dz²/g, 'dz²').replace(/dx²-y²/g, 'dx²-y²');
            traces.push({
                x: [xCenter + width/2 + 0.1], y: [yPos + textOffset],
                mode: 'text', text: [orbName], textposition: 'middle right',
                textfont: { family: 'Inter', size: 12, color: '#334155' }, hoverinfo: 'none'
            });
        });
    });

    traces.push({x: [0, 2], y: [0, 0], mode: 'lines', line: {color: '#94a3b8', width: 1, dash: 'dot'}, hoverinfo: 'none'});

    const layout = {
        title: { text: 'Orbital Energy Levels', font: {family: 'Inter', size: 14} },
        xaxis: { showgrid: false, zeroline: false, showticklabels: false, range: [0.2, 2.5] },
        yaxis: { title: 'Relative Energy', showgrid: true, zeroline: true, range: [minE - (totalRange*0.2), maxE + (totalRange*0.2)] },
        margin: { l: 50, r: 20, t: 40, b: 20 }, showlegend: false, hovermode: false
    };
    Plotly.newPlot('energy-viz', traces, layout, {displayModeBar: false, responsive: true});
    updateAnalysisText(sortedOrbs);
}

let strengthChart = null;
function renderStrengthChart() {
    const ctx = document.getElementById('strength-chart').getContext('2d');
    const dataVals = state.ligandFactors;
    const labels = geometries[state.geometry].names;
    const bgColors = dataVals.map(v => (ligandData.find(l => l.factor === v) || ligandData[2]).color);
    const data = { labels: labels,
        datasets: [
        { data: dataVals,
          backgroundColor: bgColors,
          borderRadius: 4 }
    ] };
    const config = { type: 'bar',
        data: data,
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {display: false}
            }, scales: {
                y: { beginAtZero: true, max: 2.5 }
            }
        }
    };
    if(strengthChart) { strengthChart.data = data; strengthChart.update(); } else { strengthChart = new Chart(ctx, config); }
}

// Used for the Dynamic Analysis Block
function updateAnalysisText(sortedOrbs) {
    return;
    const container = document.getElementById('analysis-text');
    const lowest = sortedOrbs[0][0]//.replace('dz²','dz²').replace('dx²-y²','dx²-y²');
    const highest = sortedOrbs[sortedOrbs.length-1][0]//.replace('dz²','dz²').replace('dx²-y²','dx²-y²');
    let html = `<p class="mb-2"><strong>Energy Landscape:</strong></p><ul class="list-disc list-inside space-y-1 ml-2 mb-4"><li>Highest Energy: <span class="font-bold text-red-600">${highest}</span></li><li>Lowest Energy: <span class="font-bold text-blue-600">${lowest}</span></li></ul>`;
    container.innerHTML = html;
}

function populateGeometrySelect() {
    const sel = document.getElementById('geometry-select');
    sel.innerHTML = '';
    Object.keys(geometries).forEach(k => {
        const opt = document.createElement('option');
        opt.value = k; opt.textContent = k.charAt(0).toUpperCase() + k.slice(1);
        sel.appendChild(opt);
    });
}

function renderLigandControls() {
    const container = document.getElementById('individual-ligand-controls');
    container.innerHTML = '';
    const geom = geometries[state.geometry];
    geom.names.forEach((name, i) => {
        const currentVal = state.ligandFactors[i];
        const currentColorData = ligandData.find(l => l.factor === currentVal) || ligandData[2];
        const color = currentColorData.color;

        const div = document.createElement('div');
        div.className = "ligand-row";

        // Color Swatch
        const swatch = `<div class="ligand-swatch" style="background-color: ${color};"></div>`;

        // Color-matched select
        let selectHTML = `<select data-idx="${i}" class="lig-select ligand-select" style="background-color: ${color};">`;
        ligandData.forEach(l => {
            selectHTML += `<option value="${l.factor}" style="background-color: ${l.color};" ${Math.abs(l.factor - currentVal) < 0.01 ? 'selected' : ''}>${l.name}</option>`;
        });
        selectHTML += `</select>`;

        div.innerHTML = `${swatch}<span class="ligand-name" title="${name}">${name}</span>${selectHTML}`;
        container.appendChild(div);
    });
    document.querySelectorAll('.lig-select').forEach(s => s.addEventListener('change', (e) => {
        state.ligandFactors[parseInt(e.target.dataset.idx)] = parseFloat(e.target.value);
        // Also update the background of the select immediately
        const newFactor = parseFloat(e.target.value);
        const newColor = (ligandData.find(l => l.factor === newFactor) || ligandData[2]).color;
        e.target.style.backgroundColor = newColor;

        updateAll();
    }));
}

function updateAll() { render3D(); renderEnergyDiagram(); renderStrengthChart(); renderLigandControls();}

populateGeometrySelect();
state.ligandFactors = new Array(6).fill(1.2);
renderLigandControls();
updateAll();

document.getElementById('geometry-select').addEventListener('change', (e) => {
    state.geometry = e.target.value;
    state.ligandFactors = new Array(geometries[state.geometry].names.length).fill(1.2);
    renderLigandControls(); updateAll();
});
document.getElementById('metal-select').addEventListener('change', (e) => { state.metalFactor = parseFloat(e.target.value); updateAll(); });
document.querySelectorAll('.orbital-btn').forEach(btn => btn.addEventListener('click', (e) => {
    document.querySelectorAll('.orbital-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    state.selectedOrbital = e.target.getAttribute('data-orb');
    render3D();
}));
document.getElementById('orbital-size').addEventListener('input', (e) => {
    state.size = e.srcElement.value;
    render3D();
});
document.getElementById('ligand-visibility').addEventListener('change', function() {
    state.ligandVisibility = this.checked;
    render3D();
});
document.getElementById('metal-visibility').addEventListener('change', function() {
    state.metalVisibility = this.checked;
    render3D();
});
document.getElementById('axis-visibility').addEventListener('change', function() {
    state.axisVisibility = this.checked;
    render3D();
});
document.getElementById('orbital-visibility').addEventListener('change', function() {
    state.orbitalVisibility = this.checked;
    render3D();
});
function resizePlots() {
    const orbital = document.getElementById('orbital-viz');
    const energy = document.getElementById('energy-viz');
    if (orbital && orbital.data) Plotly.Plots.resize(orbital);
    if (energy && energy.data) Plotly.Plots.resize(energy);
}
window.addEventListener('resize', resizePlots);
window.addEventListener('orientationchange', () => setTimeout(resizePlots, 150));
