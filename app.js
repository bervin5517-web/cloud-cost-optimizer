/* ==========================================================================
   Simulation Engine - Cloud Cost & Sustainability Optimizer
   ========================================================================== */

// --- Constants & Database Config ---
const PROVIDER_REGIONS = {
    aws: [
        { id: 'us-east-1', name: 'N. Virginia (High Carbon)', intensity: 0.45, label: 'US-East-1' },
        { id: 'us-west-2', name: 'Oregon (Hydro/Solar)', intensity: 0.07, label: 'US-West-2 (Green)' },
        { id: 'eu-west-1', name: 'Ireland (Grid Mix)', intensity: 0.27, label: 'EU-West-1' }
    ],
    azure: [
        { id: 'eastus', name: 'East US (High Carbon)', intensity: 0.45, label: 'East US' },
        { id: 'westus2', name: 'West US 2 (Green Energy)', intensity: 0.08, label: 'West US 2 (Green)' },
        { id: 'northeurope', name: 'North Europe (Wind Power)', intensity: 0.12, label: 'North Europe' }
    ],
    gcp: [
        { id: 'us-central1', name: 'Iowa (Grid Mix)', intensity: 0.38, label: 'US-Central1' },
        { id: 'us-west1', name: 'Oregon (Green Grid)', intensity: 0.07, label: 'US-West1 (Green)' },
        { id: 'asia-southeast1', name: 'Singapore (Fossil Fuel)', intensity: 0.41, label: 'Asia-Southeast1' }
    ]
};

const RESOURCE_CATALOG = {
    compute: {
        aws: { standard: 't3.xlarge', optimized: 't3.medium', priceStandard: 0.166, priceOptimized: 0.0416, watts: 80 },
        azure: { standard: 'Standard_E4s_v5', optimized: 'Standard_D2s_v5', priceStandard: 0.252, priceOptimized: 0.096, watts: 90 },
        gcp: { standard: 'n2-standard-4', optimized: 'e2-medium', priceStandard: 0.190, priceOptimized: 0.033, watts: 75 }
    },
    database: {
        aws: { standard: 'db.r5.xlarge', optimized: 'db.t3.medium', priceStandard: 0.48, priceOptimized: 0.068, watts: 120 },
        azure: { standard: 'GP_Gen5_4', optimized: 'GP_Gen5_2', priceStandard: 0.54, priceOptimized: 0.27, watts: 130 },
        gcp: { standard: 'db-custom-4-15360', optimized: 'db-custom-2-7680', priceStandard: 0.42, priceOptimized: 0.11, watts: 100 }
    },
    storage: {
        aws: { name: 'S3 Standard (Orphaned)', sizeGb: 4000, pricePerGb: 0.023, watts: 15 },
        azure: { name: 'Blob Hot (Orphaned)', sizeGb: 6000, pricePerGb: 0.018, watts: 18 },
        gcp: { name: 'GCS Standard (Orphaned)', sizeGb: 5000, pricePerGb: 0.020, watts: 16 }
    }
};

// Seed resources for initialization
const INITIAL_RESOURCES = [
    { id: 1, name: 'aws-prod-web-asg-1', provider: 'aws', type: 'compute', size: 't3.xlarge', region: 'us-east-1', costPerHour: 0.166, cpu: 8, spot: false, canOptimize: true },
    { id: 2, name: 'aws-prod-web-asg-2', provider: 'aws', type: 'compute', size: 't3.xlarge', region: 'us-east-1', costPerHour: 0.166, cpu: 6, spot: false, canOptimize: true },
    { id: 3, name: 'aws-batch-processor', provider: 'aws', type: 'compute', size: 't3.xlarge', region: 'us-east-1', costPerHour: 0.166, cpu: 12, spot: false, canMigrate: true },
    { id: 4, name: 'aws-prod-rds-replica', provider: 'aws', type: 'database', size: 'db.r5.xlarge', region: 'us-east-1', costPerHour: 0.48, cpu: 4, spot: false, canOptimize: true },
    { id: 5, name: 'aws-temp-logs-backup', provider: 'aws', type: 'storage', size: '4000 GB (Orphaned)', region: 'us-east-1', costPerHour: 0.126, cpu: 0, spot: false, canDelete: true }, // 4000 * 0.023 / 730 hr
    
    { id: 6, name: 'az-prod-api-vm', provider: 'azure', type: 'compute', size: 'Standard_E4s_v5', region: 'eastus', costPerHour: 0.252, cpu: 9, spot: false, canOptimize: true },
    { id: 7, name: 'az-batch-encoder', provider: 'azure', type: 'compute', size: 'Standard_E4s_v5', region: 'eastus', costPerHour: 0.252, cpu: 11, spot: false, canMigrate: true },
    { id: 8, name: 'az-analytics-sql', provider: 'azure', type: 'database', size: 'GP_Gen5_4', region: 'eastus', costPerHour: 0.54, cpu: 3, spot: false, canOptimize: true },
    { id: 9, name: 'az-unused-disks-vol', provider: 'azure', type: 'storage', size: '6000 GB (Orphaned)', region: 'eastus', costPerHour: 0.148, cpu: 0, spot: false, canDelete: true },
    
    { id: 10, name: 'gcp-app-node-1', provider: 'gcp', type: 'compute', size: 'n2-standard-4', region: 'us-central1', costPerHour: 0.190, cpu: 7, spot: false, canOptimize: true },
    { id: 11, name: 'gcp-replica-sql', provider: 'gcp', type: 'database', size: 'db-custom-4-15360', region: 'us-central1', costPerHour: 0.42, cpu: 2, spot: false, canOptimize: true }
];

// --- Application State ---
let resources = [...INITIAL_RESOURCES];
let trafficMultiplier = 1.0;
let isEcoRoutingEnabled = false;
let isSpotPricingEnabled = false;

// Auto-scaling active instance tracking
let autoscaledAwsInstances = [];

// Chart References
let spendChart = null;
let carbonChart = null;

// --- DOM References ---
const tableBody = document.getElementById('resources-list-body');
const recsContainer = document.getElementById('recommendations-list');

// Metric Elements
const metricSpend = document.getElementById('metric-monthly-spend');
const metricSavings = document.getElementById('metric-savings-potential');
const metricCarbon = document.getElementById('metric-carbon-footprint');
const metricEfficiency = document.getElementById('metric-efficiency');
const metricSavingsPercent = document.getElementById('metric-savings-percent');
const metricCarbonOffset = document.getElementById('metric-carbon-offset');
const metricEfficiencyEval = document.getElementById('metric-efficiency-eval');
const badgeCountMain = document.getElementById('rec-count-badge-main');
const badgeCountSidebar = document.getElementById('rec-count-badge');

// Controls Elements
const sliderTraffic = document.getElementById('slider-traffic');
const labelTraffic = document.getElementById('traffic-value');
const toggleEcoRouting = document.getElementById('toggle-eco-routing');
const toggleSpotPricing = document.getElementById('toggle-spot-pricing');
const spawnProvider = document.getElementById('spawn-provider');
const spawnType = document.getElementById('spawn-type');
const spawnRegion = document.getElementById('spawn-region');
const btnSpawnResource = document.getElementById('btn-spawn-resource');
const btnOptimizeAll = document.getElementById('btn-optimize-all');
const btnReset = document.getElementById('btn-reset-simulation');

// Modal Elements
const modalSuccess = document.getElementById('modal-success');
const modalSavedCost = document.getElementById('modal-saved-cost');
const modalSavedCarbon = document.getElementById('modal-saved-carbon');
const btnCloseModal = document.getElementById('btn-close-modal');

// --- Helper Functions ---
function getRegionDetails(provider, regionId) {
    return PROVIDER_REGIONS[provider].find(r => r.id === regionId);
}

function formatCurrency(val) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(val);
}

function calculatePowerConsumption(resource, currentTraffic) {
    let baseWatts = 0;
    
    if (resource.type === 'compute') {
        const catalog = RESOURCE_CATALOG.compute[resource.provider];
        baseWatts = resource.size === catalog.optimized ? catalog.watts / 2.5 : catalog.watts;
        // Power increases with CPU usage (active traffic scale)
        const cpuScale = (resource.cpu * currentTraffic) / 100;
        baseWatts = baseWatts * (0.4 + 0.6 * cpuScale);
    } else if (resource.type === 'database') {
        const catalog = RESOURCE_CATALOG.database[resource.provider];
        baseWatts = resource.size === catalog.optimized ? catalog.watts / 2 : catalog.watts;
    } else if (resource.type === 'storage') {
        const catalog = RESOURCE_CATALOG.storage[resource.provider];
        baseWatts = catalog.watts;
    }
    
    return baseWatts;
}

// --- Main Engine Operations ---

function renderTable(filter = 'all') {
    tableBody.innerHTML = '';
    
    const filtered = resources.filter(r => filter === 'all' || r.provider === filter);
    
    filtered.forEach(res => {
        const region = getRegionDetails(res.provider, res.region);
        const hourlyCost = res.costPerHour;
        const currentCpu = Math.min(100, Math.round(res.cpu * trafficMultiplier));
        
        // Calculate dynamic power & carbon impact for display
        const watts = calculatePowerConsumption(res, trafficMultiplier);
        const carbonKgh = (watts / 1000) * region.intensity;
        const monthlyCarbonMt = (carbonKgh * 24 * 30.5) / 1000;
        
        // Color coding for CPU usage status
        let statusClass = 'active';
        let statusText = 'Low Load';
        if (res.type === 'compute') {
            if (currentCpu > 85) {
                statusClass = 'danger';
                statusText = 'Overloaded';
            } else if (currentCpu < 15) {
                statusClass = 'warn';
                statusText = 'Underutilized';
            } else {
                statusText = 'Healthy';
            }
        } else if (res.type === 'database') {
            if (currentCpu < 10) {
                statusClass = 'warn';
                statusText = 'Idle DB';
            } else {
                statusText = 'Online';
            }
        } else if (res.type === 'storage') {
            statusText = res.name.includes('Orphaned') ? 'Unattached' : 'Mounted';
            statusClass = res.name.includes('Orphaned') ? 'warn' : 'active';
        }
        
        const row = document.createElement('tr');
        row.id = `resource-row-${res.id}`;
        if (res.isNew) {
            row.classList.add('row-new');
            res.isNew = false; // Reset flag after initial render
        }
        
        row.innerHTML = `
            <td>
                <div class="res-name-cell">
                    <i class="fa-solid ${res.type === 'compute' ? 'fa-server' : res.type === 'database' ? 'fa-database' : 'fa-box-archive'}"></i>
                    <span>${res.name}</span>
                </div>
            </td>
            <td>
                <div class="res-provider-cell">
                    <i class="fa-brands fa-${res.provider === 'gcp' ? 'google text-gcp' : res.provider === 'aws' ? 'aws text-aws' : 'microsoft text-azure'}"></i>
                    <span>${res.provider.toUpperCase()} ${res.spot ? '(Spot)' : ''}</span>
                </div>
            </td>
            <td><code>${res.size}</code></td>
            <td><span title="${region.name}">${region.label}</span></td>
            <td><strong>${formatCurrency(hourlyCost)}/hr</strong></td>
            <td>${res.type === 'storage' ? '—' : `<strong>${currentCpu}%</strong>`}</td>
            <td>${monthlyCarbonMt.toFixed(3)} MT/mo</td>
            <td>
                <div class="status-cell">
                    <span class="table-status-dot ${statusClass}"></span>
                    <span>${statusText}</span>
                </div>
            </td>
        `;
        tableBody.appendChild(row);
    });
}

function evaluateRecommendations() {
    recsContainer.innerHTML = '';
    let recommendations = [];
    
    resources.forEach(res => {
        const region = getRegionDetails(res.provider, res.region);
        
        // 1. Right-sizing virtual machines
        if (res.type === 'compute' && res.canOptimize) {
            const catalog = RESOURCE_CATALOG.compute[res.provider];
            const currentCpu = res.cpu * trafficMultiplier;
            
            // Trigger right-size if load remains low even with simulation multiplier
            if (currentCpu < 20) {
                const hourlyDiff = res.costPerHour - catalog.priceOptimized;
                const monthlySaving = hourlyDiff * 24 * 30.5;
                
                // Carbon saved
                const wattsSaved = catalog.watts - (catalog.watts / 2.5);
                const carbonSavedMt = ((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000;
                
                recommendations.push({
                    id: `rec-rightsize-${res.id}`,
                    resourceId: res.id,
                    type: 'cost',
                    title: `Downsize Virtual Machine: ${res.name}`,
                    description: `Resource is underutilized (avg CPU ${Math.round(currentCpu)}%). Downsize from ${res.size} to ${catalog.optimized}.`,
                    savings: monthlySaving,
                    carbonSavings: carbonSavedMt,
                    tag: 'Right-Size',
                    action: () => optimizeRightSize(res.id, catalog.optimized, catalog.priceOptimized)
                });
            }
        }
        
        // 2. Idle Database
        if (res.type === 'database' && res.canOptimize) {
            const catalog = RESOURCE_CATALOG.database[res.provider];
            if (res.cpu < 10) {
                const hourlyDiff = res.costPerHour - catalog.priceOptimized;
                const monthlySaving = hourlyDiff * 24 * 30.5;
                
                // Carbon saved
                const wattsSaved = catalog.watts - (catalog.watts / 2);
                const carbonSavedMt = ((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000;
                
                recommendations.push({
                    id: `rec-db-${res.id}`,
                    resourceId: res.id,
                    type: 'cost',
                    title: `Scale down Idle Database: ${res.name}`,
                    description: `Database CPU workload is ${Math.round(res.cpu)}%. Scaledown from ${res.size} to ${catalog.optimized}.`,
                    savings: monthlySaving,
                    carbonSavings: carbonSavedMt,
                    tag: 'Idle DB',
                    action: () => optimizeRightSize(res.id, catalog.optimized, catalog.priceOptimized)
                });
            }
        }
        
        // 3. Orphaned Storage volumes
        if (res.type === 'storage' && res.canDelete) {
            const monthlySaving = res.costPerHour * 24 * 30.5;
            
            // Carbon saved
            const catalog = RESOURCE_CATALOG.storage[res.provider];
            const carbonSavedMt = ((catalog.watts / 1000) * region.intensity * 24 * 30.5) / 1000;
            
            recommendations.push({
                id: `rec-del-${res.id}`,
                resourceId: res.id,
                type: 'orphan',
                title: `Purge Orphaned Volume: ${res.name}`,
                description: `Volume has had 0 read/write operations for 30+ days. Purge volume to avoid continuous storage fees.`,
                savings: monthlySaving,
                carbonSavings: carbonSavedMt,
                tag: 'Orphan Volume',
                action: () => optimizeDelete(res.id)
            });
        }
        
        // 4. Clean Energy Migration (Eco Routing)
        if (res.type === 'compute' && res.canMigrate && !isEcoRoutingEnabled) {
            // Find greener region for provider
            const greenRegion = PROVIDER_REGIONS[res.provider].find(r => r.id.includes('west'));
            if (greenRegion && res.region !== greenRegion.id) {
                const currentRegion = getRegionDetails(res.provider, res.region);
                const watts = calculatePowerConsumption(res, trafficMultiplier);
                
                // Calculate carbon difference
                const currentCarbonMt = ((watts / 1000) * currentRegion.intensity * 24 * 30.5) / 1000;
                const newCarbonMt = ((watts / 1000) * greenRegion.intensity * 24 * 30.5) / 1000;
                const carbonOffset = currentCarbonMt - newCarbonMt;
                
                recommendations.push({
                    id: `rec-migrate-${res.id}`,
                    resourceId: res.id,
                    type: 'carbon',
                    title: `Eco-Schedule: Shift ${res.name} workload`,
                    description: `Shift operations to ${greenRegion.name} grid, lowering emissions intensity by ${Math.round((1 - greenRegion.intensity/currentRegion.intensity)*100)}%.`,
                    savings: 0,
                    carbonSavings: carbonOffset,
                    tag: 'Carbon-Aware',
                    action: () => optimizeMigration(res.id, greenRegion.id)
                });
            }
        }
    });
    
    // Update Badge counts
    badgeCountSidebar.innerText = recommendations.length;
    badgeCountSidebar.style.display = recommendations.length > 0 ? 'inline-block' : 'none';
    badgeCountMain.innerText = `${recommendations.length} Alerts Detected`;
    
    if (recommendations.length === 0) {
        recsContainer.innerHTML = `
            <div class="status-indicator" style="justify-content: center; padding: 20px;">
                <i class="fa-solid fa-square-check text-green" style="font-size: 20px;"></i>
                <span style="font-weight:600; color: var(--text-primary);">Infrastructure fully optimized! No actions needed.</span>
            </div>
        `;
        return;
    }
    
    // Render list
    recommendations.forEach(rec => {
        const card = document.createElement('div');
        card.className = `rec-card rec-${rec.type}`;
        
        let iconHtml = '<i class="fa-solid fa-circle-exclamation"></i>';
        if (rec.type === 'cost') iconHtml = '<i class="fa-solid fa-down-left-and-up-right-to-center"></i>';
        if (rec.type === 'carbon') iconHtml = '<i class="fa-solid fa-leaf"></i>';
        if (rec.type === 'orphan') iconHtml = '<i class="fa-solid fa-trash-can"></i>';
        
        let savingsLabelHtml = '';
        if (rec.savings > 0) savingsLabelHtml = `<span class="rec-tag rec-tag-saving">Save ${formatCurrency(rec.savings)}/mo</span>`;
        if (rec.carbonSavings > 0) savingsLabelHtml += `<span class="rec-tag rec-tag-saving" style="background: rgba(5,150,105,0.15); color: #34d399;">Offset ${rec.carbonSavings.toFixed(2)} MT/mo</span>`;
        
        card.innerHTML = `
            <div class="rec-info-group">
                <div class="rec-badge-icon">${iconHtml}</div>
                <div class="rec-details">
                    <h4>${rec.title}</h4>
                    <p>${rec.description}</p>
                    <div class="rec-meta-tags">
                        <span class="rec-tag rec-tag-provider">${rec.tag}</span>
                        ${savingsLabelHtml}
                    </div>
                </div>
            </div>
            <button class="btn btn-accent-sm" id="btn-apply-rec-${rec.id}">
                Apply Plan
            </button>
        `;
        recsContainer.appendChild(card);
        
        // Dynamic event binding
        document.getElementById(`btn-apply-rec-${rec.id}`).addEventListener('click', () => {
            rec.action();
            triggerSingleSavingsEffect(rec.savings, rec.carbonSavings);
        });
    });
}

function calculateDashboardMetrics() {
    let totalHourlyCost = 0;
    let potentialSavings = 0;
    let totalPowerKwh = 0;
    let carbonFootprintMt = 0;
    let carbonOffsetPotentialMt = 0;
    
    let totalCpuSum = 0;
    let computeNodesCount = 0;
    
    resources.forEach(res => {
        const region = getRegionDetails(res.provider, res.region);
        
        // 1. Costs
        totalHourlyCost += res.costPerHour;
        
        // 2. Power & Carbon
        const watts = calculatePowerConsumption(res, trafficMultiplier);
        totalPowerKwh += (watts / 1000) * 24 * 30.5;
        
        const carbonKg = (watts / 1000) * region.intensity * 24 * 30.5;
        carbonFootprintMt += carbonKg / 1000;
        
        // 3. Compute efficiency metrics
        if (res.type === 'compute') {
            totalCpuSum += Math.min(100, res.cpu * trafficMultiplier);
            computeNodesCount++;
        }
        
        // 4. Optimization potential totals
        if (res.canOptimize) {
            if (res.type === 'compute') {
                const catalog = RESOURCE_CATALOG.compute[res.provider];
                if ((res.cpu * trafficMultiplier) < 20) {
                    potentialSavings += (res.costPerHour - catalog.priceOptimized) * 24 * 30.5;
                    // Carbon potential offset
                    const wattsSaved = catalog.watts - (catalog.watts / 2.5);
                    carbonOffsetPotentialMt += (((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000);
                }
            } else if (res.type === 'database') {
                const catalog = RESOURCE_CATALOG.database[res.provider];
                if (res.cpu < 10) {
                    potentialSavings += (res.costPerHour - catalog.priceOptimized) * 24 * 30.5;
                    const wattsSaved = catalog.watts - (catalog.watts / 2);
                    carbonOffsetPotentialMt += (((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000);
                }
            }
        }
        if (res.canDelete && res.type === 'storage') {
            potentialSavings += res.costPerHour * 24 * 30.5;
            const catalog = RESOURCE_CATALOG.storage[res.provider];
            carbonOffsetPotentialMt += (((catalog.watts / 1000) * region.intensity * 24 * 30.5) / 1000);
        }
        
        // Carbon-aware scheduler migration potential offset
        if (res.canMigrate && !isEcoRoutingEnabled && res.type === 'compute') {
            const greenRegion = PROVIDER_REGIONS[res.provider].find(r => r.id.includes('west'));
            if (greenRegion && res.region !== greenRegion.id) {
                const watts = calculatePowerConsumption(res, trafficMultiplier);
                const currentCarbonKg = (watts / 1000) * region.intensity * 24 * 30.5;
                const ecoCarbonKg = (watts / 1000) * greenRegion.intensity * 24 * 30.5;
                carbonOffsetPotentialMt += (currentCarbonKg - ecoCarbonKg) / 1000;
            }
        }
    });
    
    const monthlySpend = totalHourlyCost * 24 * 30.5;
    
    // Set text displays
    metricSpend.innerText = formatCurrency(monthlySpend);
    metricSavings.innerText = formatCurrency(potentialSavings);
    metricCarbon.innerText = `${carbonFootprintMt.toFixed(2)} MT`;
    
    // Secondary notes under metrics
    const savingPercent = monthlySpend > 0 ? Math.round((potentialSavings / monthlySpend) * 100) : 0;
    metricSavingsPercent.innerText = `${savingPercent}% waste detected`;
    metricCarbonOffset.innerText = `${carbonOffsetPotentialMt.toFixed(2)} MT CO2e potential offset`;
    
    const avgCpu = computeNodesCount > 0 ? Math.round(totalCpuSum / computeNodesCount) : 0;
    metricEfficiency.innerText = `${avgCpu}%`;
    
    let efficiencyText = 'Optimal Load';
    if (avgCpu < 15) {
        efficiencyText = 'Critical Waste (Underutilized)';
        metricEfficiency.className = 'metric-value text-aws';
    } else if (avgCpu > 85) {
        efficiencyText = 'Critical Load (Bottleneck risk)';
        metricEfficiency.className = 'metric-value text-coral';
    } else {
        efficiencyText = 'Balanced Execution';
        metricEfficiency.className = 'metric-value text-green';
    }
    metricEfficiencyEval.innerText = efficiencyText;
    
    // Update live Chart metrics
    updateChartsData();
}

// --- Optimization Action Executions ---

function optimizeRightSize(resourceId, optimizedSize, newPrice) {
    const row = document.getElementById(`resource-row-${resourceId}`);
    if (row) {
        row.classList.add('row-optimizing');
    }
    
    setTimeout(() => {
        resources = resources.map(res => {
            if (res.id === resourceId) {
                return {
                    ...res,
                    size: optimizedSize,
                    costPerHour: newPrice,
                    canOptimize: false // fully optimized
                };
            }
            return res;
        });
        
        refreshDashboard();
    }, 800);
}

function optimizeDelete(resourceId) {
    const row = document.getElementById(`resource-row-${resourceId}`);
    if (row) {
        row.classList.add('row-deleting');
    }
    
    setTimeout(() => {
        resources = resources.filter(res => res.id !== resourceId);
        refreshDashboard();
    }, 500);
}

function optimizeMigration(resourceId, targetRegionId) {
    const row = document.getElementById(`resource-row-${resourceId}`);
    if (row) {
        row.classList.add('row-optimizing');
    }
    
    setTimeout(() => {
        resources = resources.map(res => {
            if (res.id === resourceId) {
                return {
                    ...res,
                    region: targetRegionId,
                    canMigrate: false
                };
            }
            return res;
        });
        refreshDashboard();
    }, 800);
}

function optimizeAllInfrastructure() {
    let totalSavedMonthly = 0;
    let totalCarbonPrevented = 0;
    
    // Track savings for dialog
    resources.forEach(res => {
        const region = getRegionDetails(res.provider, res.region);
        
        // 1. Right size Compute
        if (res.type === 'compute' && res.canOptimize) {
            const catalog = RESOURCE_CATALOG.compute[res.provider];
            if ((res.cpu * trafficMultiplier) < 20) {
                totalSavedMonthly += (res.costPerHour - catalog.priceOptimized) * 24 * 30.5;
                const wattsSaved = catalog.watts - (catalog.watts / 2.5);
                totalCarbonPrevented += ((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000;
            }
        }
        
        // 2. Right size DBs
        if (res.type === 'database' && res.canOptimize) {
            const catalog = RESOURCE_CATALOG.database[res.provider];
            if (res.cpu < 10) {
                totalSavedMonthly += (res.costPerHour - catalog.priceOptimized) * 24 * 30.5;
                const wattsSaved = catalog.watts - (catalog.watts / 2);
                totalCarbonPrevented += ((wattsSaved / 1000) * region.intensity * 24 * 30.5) / 1000;
            }
        }
        
        // 3. Purge storage
        if (res.type === 'storage' && res.canDelete) {
            totalSavedMonthly += res.costPerHour * 24 * 30.5;
            const catalog = RESOURCE_CATALOG.storage[res.provider];
            totalCarbonPrevented += ((catalog.watts / 1000) * region.intensity * 24 * 30.5) / 1000;
        }
        
        // 4. Migration Carbon Optimization
        if (res.type === 'compute' && res.canMigrate && !isEcoRoutingEnabled) {
            const greenRegion = PROVIDER_REGIONS[res.provider].find(r => r.id.includes('west'));
            if (greenRegion && res.region !== greenRegion.id) {
                const watts = calculatePowerConsumption(res, trafficMultiplier);
                const currentCarbon = (watts / 1000) * region.intensity * 24 * 30.5;
                const greenCarbon = (watts / 1000) * greenRegion.intensity * 24 * 30.5;
                totalCarbonPrevented += (currentCarbon - greenCarbon) / 1000;
            }
        }
    });
    
    // Apply state changes to all
    resources = resources.map(res => {
        // Optimize Compute
        if (res.type === 'compute' && res.canOptimize && (res.cpu * trafficMultiplier) < 20) {
            const catalog = RESOURCE_CATALOG.compute[res.provider];
            return { ...res, size: catalog.optimized, costPerHour: catalog.priceOptimized, canOptimize: false };
        }
        // Optimize Databases
        if (res.type === 'database' && res.canOptimize && res.cpu < 10) {
            const catalog = RESOURCE_CATALOG.database[res.provider];
            return { ...res, size: catalog.optimized, costPerHour: catalog.priceOptimized, canOptimize: false };
        }
        // Optimize Migrations
        if (res.type === 'compute' && res.canMigrate) {
            const greenRegion = PROVIDER_REGIONS[res.provider].find(r => r.id.includes('west'));
            return { ...res, region: greenRegion.id, canMigrate: false };
        }
        return res;
    }).filter(res => !(res.type === 'storage' && res.canDelete)); // Remove orphaned storage
    
    refreshDashboard();
    
    // Display Modal Success with counters
    if (totalSavedMonthly > 0 || totalCarbonPrevented > 0) {
        modalSavedCost.innerText = formatCurrency(totalSavedMonthly);
        modalSavedCarbon.innerText = `${totalCarbonPrevented.toFixed(2)} MT`;
        modalSuccess.classList.add('active');
    }
}

// Single apply savings feedback effect (brief alert/notification or incremental totals update)
function triggerSingleSavingsEffect(savings, carbon) {
    if (savings > 0 || carbon > 0) {
        // We could log details, metrics update handles calculations dynamically
    }
}

// --- Interactive Simulation Adjusters ---

// Traffic scale handler
sliderTraffic.addEventListener('input', (e) => {
    trafficMultiplier = parseFloat(e.target.value);
    labelTraffic.innerText = `${trafficMultiplier.toFixed(1)}x (${trafficMultiplier === 1 ? 'Normal' : trafficMultiplier > 1 ? 'Peak Traffic' : 'Low Idle'})`;
    
    // Handle Auto-scaling emulation
    handleAutoScalingSpikes();
    
    refreshDashboard();
});

// Auto-scaling system emulation
function handleAutoScalingSpikes() {
    if (trafficMultiplier >= 2.0 && autoscaledAwsInstances.length === 0) {
        // Spawn 2 VM nodes to handle spike in us-east-1
        const id1 = Date.now() + 100;
        const id2 = Date.now() + 102;
        
        const price = RESOURCE_CATALOG.compute.aws.standard;
        const spotPrice = price * 0.3; // 70% cheaper
        
        const newInstance1 = {
            id: id1,
            name: `aws-web-autoscale-${autoscaledAwsInstances.length + 1}`,
            provider: 'aws',
            type: 'compute',
            size: RESOURCE_CATALOG.compute.aws.standard,
            region: 'us-east-1',
            costPerHour: isSpotPricingEnabled ? spotPrice : price,
            cpu: 65,
            spot: isSpotPricingEnabled,
            isNew: true,
            canOptimize: false // active autoscaled VM
        };
        
        const newInstance2 = {
            id: id2,
            name: `aws-web-autoscale-${autoscaledAwsInstances.length + 2}`,
            provider: 'aws',
            type: 'compute',
            size: RESOURCE_CATALOG.compute.aws.standard,
            region: 'us-east-1',
            costPerHour: isSpotPricingEnabled ? spotPrice : price,
            cpu: 58,
            spot: isSpotPricingEnabled,
            isNew: true,
            canOptimize: false
        };
        
        resources.push(newInstance1, newInstance2);
        autoscaledAwsInstances.push(id1, id2);
    } else if (trafficMultiplier < 2.0 && autoscaledAwsInstances.length > 0) {
        // Auto-scale down (remove instances)
        resources = resources.filter(res => !autoscaledAwsInstances.includes(res.id));
        autoscaledAwsInstances = [];
    }
}

// Eco-Routing logic toggle (carbon intensity mitigation)
toggleEcoRouting.addEventListener('change', (e) => {
    isEcoRoutingEnabled = e.target.checked;
    
    if (isEcoRoutingEnabled) {
        // Shift eligible workloads to greener zones
        resources = resources.map(res => {
            if (res.type === 'compute' && res.canMigrate) {
                const greenRegion = PROVIDER_REGIONS[res.provider].find(r => r.id.includes('west'));
                return {
                    ...res,
                    region: greenRegion.id
                };
            }
            return res;
        });
    } else {
        // Shift back to high-intensity default regions
        resources = resources.map(res => {
            // Find batch nodes that were shifted
            if (res.type === 'compute' && res.name.includes('batch')) {
                const primaryRegion = PROVIDER_REGIONS[res.provider][0].id; // first index is high carbon
                return {
                    ...res,
                    region: primaryRegion
                };
            }
            return res;
        });
    }
    
    refreshDashboard();
});

// Spot Instance Pricing toggle
toggleSpotPricing.addEventListener('change', (e) => {
    isSpotPricingEnabled = e.target.checked;
    
    resources = resources.map(res => {
        if (res.type === 'compute') {
            const catalog = RESOURCE_CATALOG.compute[res.provider];
            const basePrice = res.size === catalog.optimized ? catalog.priceOptimized : catalog.priceStandard;
            
            return {
                ...res,
                spot: isSpotPricingEnabled,
                costPerHour: isSpotPricingEnabled ? basePrice * 0.3 : basePrice
            };
        }
        return res;
    });
    
    refreshDashboard();
});

// Dynamic options update when Spawner Provider drops down
spawnProvider.addEventListener('change', (e) => {
    populateRegionsDropdown(e.target.value);
});

function populateRegionsDropdown(provider) {
    spawnRegion.innerHTML = '';
    const regions = PROVIDER_REGIONS[provider];
    regions.forEach(reg => {
        const option = document.createElement('option');
        option.value = reg.id;
        option.innerText = reg.name;
        spawnRegion.appendChild(option);
    });
}

// Spawn simulated resource logic
btnSpawnResource.addEventListener('click', () => {
    const provider = spawnProvider.value;
    const type = spawnType.value;
    const regionId = spawnRegion.value;
    
    const region = getRegionDetails(provider, regionId);
    let sizeName = '';
    let cost = 0;
    let cpuVal = 0;
    let rName = `${provider}-custom-${type}-${Math.floor(Math.random() * 900) + 100}`;
    
    if (type === 'compute') {
        const catalog = RESOURCE_CATALOG.compute[provider];
        sizeName = catalog.standard;
        cost = isSpotPricingEnabled ? catalog.priceStandard * 0.3 : catalog.priceStandard;
        cpuVal = Math.floor(Math.random() * 25) + 3; // low CPU to trigger optimization alerts
    } else if (type === 'database') {
        const catalog = RESOURCE_CATALOG.database[provider];
        sizeName = catalog.standard;
        cost = catalog.priceStandard;
        cpuVal = Math.floor(Math.random() * 15) + 2;
    } else if (type === 'storage') {
        const catalog = RESOURCE_CATALOG.storage[provider];
        sizeName = `5000 GB (Orphaned)`;
        cost = catalog.pricePerGb * 5000 / 730; // cost per hour
        cpuVal = 0;
    }
    
    const newResource = {
        id: Date.now(),
        name: rName,
        provider: provider,
        type: type,
        size: sizeName,
        region: regionId,
        costPerHour: cost,
        cpu: cpuVal,
        spot: type === 'compute' && isSpotPricingEnabled,
        isNew: true,
        canOptimize: type !== 'storage',
        canDelete: type === 'storage',
        canMigrate: type === 'compute'
    };
    
    resources.push(newResource);
    refreshDashboard();
});

// Close success optimization dialog
btnCloseModal.addEventListener('click', () => {
    modalSuccess.classList.remove('active');
});

// Reset simulation context
btnReset.addEventListener('click', () => {
    resources = JSON.parse(JSON.stringify(INITIAL_RESOURCES));
    trafficMultiplier = 1.0;
    isEcoRoutingEnabled = false;
    isSpotPricingEnabled = false;
    autoscaledAwsInstances = [];
    
    // Reset controls UI
    sliderTraffic.value = 1.0;
    labelTraffic.innerText = 'Normal (1.0x)';
    toggleEcoRouting.checked = false;
    toggleSpotPricing.checked = false;
    
    refreshDashboard();
});

// Optimize All Infrastructure click handler
btnOptimizeAll.addEventListener('click', () => {
    optimizeAllInfrastructure();
});

// --- Telemetry & Chart rendering logic ---

function initCharts() {
    const spendCtx = document.getElementById('chart-spend-distribution').getContext('2d');
    spendChart = new Chart(spendCtx, {
        type: 'doughnut',
        data: {
            labels: ['AWS', 'Azure', 'GCP'],
            datasets: [{
                data: [0, 0, 0],
                backgroundColor: ['#ff9900', '#008ad7', '#4285f4'],
                borderWidth: 1,
                borderColor: '#111827'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    labels: { color: '#94a3b8', font: { family: 'Inter', size: 11 } }
                }
            },
            cutout: '65%'
        }
    });

    const carbonCtx = document.getElementById('chart-carbon-intensity').getContext('2d');
    carbonChart = new Chart(carbonCtx, {
        type: 'bar',
        data: {
            labels: [],
            datasets: [{
                label: 'Carbon Intensity (kg CO2/kWh)',
                data: [],
                backgroundColor: [],
                borderWidth: 0,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false }
            },
            scales: {
                x: {
                    grid: { display: false },
                    ticks: { color: '#94a3b8', font: { family: 'Inter', size: 9 } }
                },
                y: {
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    ticks: { color: '#94a3b8', font: { family: 'Inter', size: 9 } }
                }
            }
        }
    });
}

function updateChartsData() {
    if (!spendChart || !carbonChart) return;
    
    // 1. Spend Doughnut Calculations
    let awsSpend = 0, azureSpend = 0, gcpSpend = 0;
    
    resources.forEach(res => {
        const monthlyCost = res.costPerHour * 24 * 30.5;
        if (res.provider === 'aws') awsSpend += monthlyCost;
        if (res.provider === 'azure') azureSpend += monthlyCost;
        if (res.provider === 'gcp') gcpSpend += monthlyCost;
    });
    
    spendChart.data.datasets[0].data = [awsSpend, azureSpend, gcpSpend];
    spendChart.update();
    
    // 2. Regional Carbon Bar Calculations
    const regionEmissionMix = {};
    const regionColors = [];
    
    resources.forEach(res => {
        const region = getRegionDetails(res.provider, res.region);
        if (!regionEmissionMix[region.label]) {
            regionEmissionMix[region.label] = region.intensity;
        }
    });
    
    const labels = Object.keys(regionEmissionMix);
    const intensities = Object.values(regionEmissionMix);
    
    intensities.forEach(intensity => {
        // Color green regions emerald, high carbon regions coral
        if (intensity <= 0.15) {
            regionColors.push('#10b981'); // Eco green
        } else if (intensity > 0.40) {
            regionColors.push('#ef4444'); // High warning coral
        } else {
            regionColors.push('#8b5cf6'); // Normal blend purple
        }
    });
    
    carbonChart.data.labels = labels;
    carbonChart.data.datasets[0].data = intensities;
    carbonChart.data.datasets[0].backgroundColor = regionColors;
    carbonChart.update();
}

// --- Navigation tabs filter binding ---
document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        e.target.classList.add('active');
        
        const filter = e.target.getAttribute('data-filter');
        renderTable(filter);
    });
});

// Sidebar links navigation clicks (smooth transitions/scrolls/visual feedback)
document.querySelectorAll('.nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.nav-item').forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        
        const targetId = item.id;
        if (targetId === 'nav-resources') {
            document.querySelector('.panel-resources').scrollIntoView({ behavior: 'smooth' });
        } else if (targetId === 'nav-recommendations') {
            document.querySelector('.panel-recommendations').scrollIntoView({ behavior: 'smooth' });
        } else if (targetId === 'nav-simulation') {
            document.querySelector('.panel-controls').scrollIntoView({ behavior: 'smooth' });
        } else {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    });
});

// --- Initialization Lifecycle ---

function refreshDashboard() {
    renderTable(document.querySelector('.tab-btn.active').getAttribute('data-filter'));
    evaluateRecommendations();
    calculateDashboardMetrics();
}

function init() {
    initCharts();
    populateRegionsDropdown('aws'); // Seed region dropdown
    refreshDashboard();
}

window.addEventListener('DOMContentLoaded', init);
