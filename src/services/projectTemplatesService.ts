import {
  Project,
  ProjectComponent,
  MaterialItem,
  MaintenanceTask,
  ProjectRisk,
  GanttItem,
  LayoutMarker,
  ExpenseEntry,
  addDaysIso,
  createDefaultBudgetConfig,
  createDefaultLayout,
  createDefaultTimeline,
  toLocalIsoDate,
} from '../types/project';

export interface ProjectTemplateDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  dimensions: string;
  environmentConditions: string;
  primaryMedium: string;
  isSeasonal: boolean;
  hardinessZoneOrClimate: string;
  summary: string;
  constructionGuide: string[];
  tipsAndPitfalls: string[];
  components: Array<Omit<ProjectComponent, 'id' | 'isReadyOrInstalled'>>;
  materials: Array<Omit<MaterialItem, 'id' | 'purchased'>>;
  maintenanceTasks: Array<Omit<MaintenanceTask, 'id' | 'completed' | 'status'>>;
  risks: Array<Omit<ProjectRisk, 'id' | 'createdAt' | 'updatedAt' | 'linkedMilestoneId'>>;
  badge: string;
}

export const PROJECT_TEMPLATES: ProjectTemplateDefinition[] = [
  {
    id: 'tmpl_timber_workshop',
    name: 'Timber Frame Workshop & Storage Shed',
    category: 'Carpentry & Workshop',
    badge: 'Workshop',
    description:
      'A 12x16 ft insulated timber-frame workshop with heavy-duty workbench, dust extraction ducting, French cleat tool walls, and weather-sealed double doors.',
    dimensions: '12 ft x 16 ft (192 sq ft footprint, 10 ft ridge height)',
    environmentConditions: 'Outdoor gravel pad footer / partially shaded site',
    primaryMedium: 'Rough-sawn Douglas Fir, 2x6 framing, galvanized hardware',
    isSeasonal: true,
    hardinessZoneOrClimate: 'Temperate (Zone 6b - 8b)',
    summary:
      'A practical 12x16 ft backyard workshop combining post-and-beam framing with rockwool wall insulation, clean power distribution, and modular French cleat storage. Gravel-backed concrete piers prevent moisture wicking while allowing airflow under the floor joists.',
    constructionGuide: [
      'Step 1: Excavate and compact gravel pad; set 9 frost-depth concrete piers with elevated galvanized post bases.',
      'Step 2: Assemble 2x6 pressure-treated floor joists, install tongue-and-groove subfloor, and verify diagonal squareness.',
      'Step 3: Frame walls with 16 in O.C. studs, double top plates, ridge beam, and roof rafters; brace plumb.',
      'Step 4: Install exterior sheathing, breathable weather barrier, metal roofing, drip edge, and double doors.',
      'Step 5: Rough-in 20A circuits and dust collection ports, insulate bays with rockwool, and hang interior plywood walls.',
    ],
    tipsAndPitfalls: [
      'Keep timber sills elevated above splashback height using galvanized standoffs and flashing.',
      'Place electrical outlets at 48 inches above floor level so workbenches never block access.',
      'Seal all exposed end-grain immediately after cutting to minimize checking and seasonal movement.',
    ],
    components: [
      {
        name: 'Pressure-Treated Skid & Floor Frame',
        type: 'structural',
        primaryWindowOrPhase: 'Phase 1 - Foundation',
        secondaryWindowOrPhase: 'Phase 2 - Deck',
        maintenanceWindow: 'Annual inspection',
        specifications: '2x6 UC4A treated lumber, 16 in O.C.',
        spacingOrQuantity: '192 sq ft floor system',
        notes: 'Check diagonals are equal before fastening subfloor sheets.',
      },
      {
        name: 'French Cleat Wall Storage System',
        type: 'hardware',
        primaryWindowOrPhase: 'Phase 5 - Fit-out',
        secondaryWindowOrPhase: 'Phase 5 - Organization',
        maintenanceWindow: 'Ongoing',
        specifications: '3/4 in Baltic birch plywood cut at 45° bevel',
        spacingOrQuantity: '24 linear ft of rails',
        notes: 'Mount directly into studs with #10 x 3 in structural screws.',
      },
      {
        name: 'Cyclone Dust Extraction Port & Circuit',
        type: 'electrical',
        primaryWindowOrPhase: 'Phase 5 - Rough-in',
        secondaryWindowOrPhase: 'Phase 5 - Commissioning',
        maintenanceWindow: 'Monthly filter clean',
        specifications: '20A dedicated GFCI circuit, 4 in grounded duct',
        spacingOrQuantity: '3 blast-gate drops',
        notes: 'Run static grounding wire along PVC segments.',
      },
    ],
    materials: [
      { item: '2x6 Kiln-Dried Framing Lumber', category: 'Lumber & Timber', quantity: '65 boards', estimatedCost: 780, supplierOrSource: 'Local Lumberyard' },
      { item: '3/4" Tongue-and-Groove Subfloor Plywood', category: 'Lumber & Timber', quantity: '8 sheets', estimatedCost: 360, supplierOrSource: 'Building Supply' },
      { item: 'Standing-Seam Metal Roofing Panels', category: 'Lumber & Timber', quantity: '260 sq ft', estimatedCost: 520, supplierOrSource: 'Metal Supply' },
      { item: 'Galvanized Post Bases & Structural Screws', category: 'Hardware & Fasteners', quantity: '1 lot', estimatedCost: 190, supplierOrSource: 'Hardware Store' },
      { item: 'R-15 Rockwool Batt Insulation', category: 'Other', quantity: '6 packs', estimatedCost: 420, supplierOrSource: 'Home Center' },
    ],
    maintenanceTasks: [
      { title: 'Inspect roof fasteners, flashing & door seals', season: 'Spring', frequency: 'Seasonal startup', instructions: 'Check silicone around ridge cap and tighten backed-out screws.', priority: 'High', targetMonth: 'April' },
      { title: 'Clean cyclone dust filter & inspect GFCI trip', season: 'Summer', frequency: 'Monthly', instructions: 'Empty bin and press test/reset on workshop outlets.', priority: 'Medium', targetMonth: 'July' },
      { title: 'Re-seal exterior trim & clear perimeter gravel', season: 'Autumn', frequency: 'Annual inspection', instructions: 'Remove leaf litter from sill edges to preserve airflow.', priority: 'High', targetMonth: 'October' },
    ],
    risks: [
      { title: 'Ground moisture rot under floor joists', description: 'Poor drainage under gravel pad reduces timber lifespan.', severity: 'High', status: 'Open', category: 'Site Prep', mitigation: 'Slope grade away 2% and maintain 6 in compacted crushed stone.' },
      { title: 'Undersized electrical sub-panel', description: 'Running saw and dust collector together can trip a single 15A breaker.', severity: 'Medium', status: 'Open', category: 'Electrical', mitigation: 'Run separate 20A circuits for stationary tools and lighting.' },
    ],
  },
  {
    id: 'tmpl_offgrid_solar',
    name: 'Off-Grid 5kW Solar & LiFePO4 Battery Setup',
    category: 'Renewable Energy & Solar',
    badge: 'Solar',
    description:
      'Ground-mounted 5kW bifacial photovoltaic array connected to an MPPT hybrid inverter and 48V 200Ah lithium iron phosphate battery bank for independent power.',
    dimensions: '12 panels (approx. 24 ft x 12 ft ground rack footprint)',
    environmentConditions: 'Full Sun (unobstructed solar window)',
    primaryMedium: 'Anodized aluminum racking, copper wiring, LiFePO4 cells',
    isSeasonal: true,
    hardinessZoneOrClimate: 'High Solar Irradiance / All-Climate Rated',
    summary:
      'A modular off-grid solar microgrid designed for clean backup and workshop autonomy. Twelve bifacial panels feed dual MPPT strings into a 48V hybrid inverter with 10.2 kWh usable LiFePO4 storage, surge suppression, and rapid DC shutdown disconnects.',
    constructionGuide: [
      'Step 1: Survey shade profile across summer and winter solstice angles; stake ground-mount footings.',
      'Step 2: Pour concrete ballasts/piers and assemble anodized aluminum rails with stainless hardware.',
      'Step 3: Mount PV modules, verify string Voc stays safely below MPPT max voltage, and run PV wire in UV conduit.',
      'Step 4: Install DC disconnect, surge arrestor, hybrid inverter, busbars, and 48V LiFePO4 rack with Class-T fuse.',
      'Step 5: Torque all terminals to spec, verify polarity twice, commission BMS settings, and run load test.',
    ],
    tipsAndPitfalls: [
      'Always use a Class-T fuse within 7 inches of the positive LiFePO4 battery busbar.',
      'Keep LiFePO4 cells above 0°C during charging; add thermostatic pads in freezing climates.',
      'Size copper battery cables generously to keep voltage drop below 1.5% under peak inverter surge.',
    ],
    components: [
      { name: '420W Bifacial Solar Panels', type: 'electrical', primaryWindowOrPhase: 'Phase 3 - Mounting', secondaryWindowOrPhase: 'Phase 3 - Wiring', maintenanceWindow: 'Bi-annual wash', specifications: 'Voc 38V, Isc 13.8A, IP68', spacingOrQuantity: '12 panels (2 strings of 6)', notes: 'Ground rack aluminum frame continuously.' },
      { name: '48V 100Ah LiFePO4 Rack Batteries', type: 'electrical', primaryWindowOrPhase: 'Phase 4 - Storage', secondaryWindowOrPhase: 'Phase 5 - Commissioning', maintenanceWindow: 'Quarterly BMS check', specifications: '5.12 kWh each, 100A smart BMS', spacingOrQuantity: '2 modules in parallel', notes: 'Balance state of charge before paralleling.' },
      { name: 'Class-T Fuse & DC Surge Arrestor Pack', type: 'hardware', primaryWindowOrPhase: 'Phase 4 - Safety', secondaryWindowOrPhase: 'Phase 5 - Verification', maintenanceWindow: 'Annual torque audit', specifications: '250A Class-T, Type 2 SPD', spacingOrQuantity: '1 protection set', notes: 'Label emergency rapid-shutoff clearly.' },
    ],
    materials: [
      { item: '420W Bifacial Solar Panels', category: 'Electrical & Solar', quantity: '12 panels', estimatedCost: 1920, supplierOrSource: 'Solar Distributor' },
      { item: '48V 100Ah LiFePO4 Server-Rack Battery', category: 'Electrical & Solar', quantity: '2 units', estimatedCost: 1850, supplierOrSource: 'Energy Wholesale' },
      { item: '6kW Hybrid 48V MPPT Inverter', category: 'Electrical & Solar', quantity: '1 unit', estimatedCost: 1150, supplierOrSource: 'Renewable Supply' },
      { item: 'Ground-Mount Aluminum Racking Kit', category: 'Hardware & Fasteners', quantity: '1 kit', estimatedCost: 680, supplierOrSource: 'Solar Hardware' },
      { item: '4/0 AWG Copper Cables, Conduit & Class-T Fuse', category: 'Electrical & Solar', quantity: '1 lot', estimatedCost: 340, supplierOrSource: 'Electrical Depot' },
    ],
    maintenanceTasks: [
      { title: 'Clean pollen/dust from solar array glass', season: 'Spring', frequency: 'Seasonal startup', instructions: 'Rinse early morning with soft brush and mild water.', priority: 'Medium', targetMonth: 'March' },
      { title: 'Audit terminal torque & BMS cell delta', season: 'Autumn', frequency: 'Annual inspection', instructions: 'Check IR temp under load and confirm cell imbalance <30mV.', priority: 'High', targetMonth: 'September' },
      { title: 'Verify cold-weather battery enclosure heat', season: 'Winter', frequency: 'Monthly', instructions: 'Confirm heater engages before cell temps drop near freezing.', priority: 'High', targetMonth: 'January' },
    ],
    risks: [
      { title: 'Over-voltage string trip on cold mornings', description: 'PV Voc rises sharply below freezing temperatures.', severity: 'Critical', status: 'Open', category: 'Safety', mitigation: 'Derate string count by +20% Voc margin for record low site temp.' },
      { title: 'Battery shipment delay', description: 'Freight hazmat restrictions can delay lithium cell delivery.', severity: 'Medium', status: 'Open', category: 'Supply Chain', mitigation: 'Order batteries 3–4 weeks ahead of inverter rough-in.' },
    ],
  },
  {
    id: 'tmpl_wildlife_pond',
    name: 'Natural Wildlife Ecosystem Pond & Bog',
    category: 'Pond & Water Feature',
    badge: 'Aquatic',
    description:
      'A 14x20 ft natural pond with rock waterfall aeration, multi-tier marginal bog shelves, and shallow pebble beach to support local biodiversity.',
    dimensions: '14 ft x 20 ft, depth graduated from 6 in to 32 in',
    environmentConditions: 'Partial Shade (4-6 hours direct sun)',
    primaryMedium: '45-mil EPDM membrane, granite coping boulders, aquatic compost',
    isSeasonal: true,
    hardinessZoneOrClimate: 'Temperate (Zone 5 - 9)',
    summary:
      'An ecologically balanced backyard pond designed without harsh chemicals. Multi-depth shelves give emergent wetland plants natural filtration zones, while a shallow pebble ramp provides safe drinking and exit access for birds, amphibians, and pollinators.',
    constructionGuide: [
      'Step 1: Stake pond perimeter and verify level datum line across all edges with a water level.',
      'Step 2: Excavate 6 in shallow beach, 14 in marginal shelves, and 32 in deep winter refuge basin.',
      'Step 3: Remove sharp roots/stones, lay protective geotextile underlayment, and drape 45-mil EPDM liner.',
      'Step 4: Place coping boulders, gravel bed, and pump-fed bog waterfall; backfill shelves with aquatic substrate.',
      'Step 5: Fill slowly, dechlorinate, cycle filtration for 72 hrs, and plant native marginals and oxygenators.',
    ],
    tipsAndPitfalls: [
      'Never use PVC pool liners for wildlife ponds; always specify fish-safe 45-mil EPDM.',
      'Leave at least one gentle sloped pebble edge so small wildlife can always climb out safely.',
      'Shade 50–65% of the surface with floating plants to prevent summer algae blooms naturally.',
    ],
    components: [
      { name: '45-mil EPDM Liner & Underlayment', type: 'aquatic', primaryWindowOrPhase: 'Phase 3 - Lining', secondaryWindowOrPhase: 'Phase 4 - Fill', maintenanceWindow: 'Annual edge check', specifications: 'Fish-safe EPDM, 20x25 ft sheet', spacingOrQuantity: '1 liner + geotextile pad', notes: 'Allow 18 in overlap around perimeter trench.' },
      { name: 'Bog Bio-Filter & Waterfall Spillway', type: 'hardware', primaryWindowOrPhase: 'Phase 4 - Plumbing', secondaryWindowOrPhase: 'Phase 5 - Cycling', maintenanceWindow: 'Seasonal cleanout', specifications: '3,000 GPH solids-handling pump + 2 in flex PVC', spacingOrQuantity: '1 circulation loop', notes: 'Use check valve only if above static waterline.' },
      { name: 'Native Marginal & Oxygenating Flora', type: 'biological', primaryWindowOrPhase: 'Spring - Planting', secondaryWindowOrPhase: 'Summer - Establishment', maintenanceWindow: 'Autumn trim', specifications: 'Iris, sedge, water lily, hornwort', spacingOrQuantity: '18–24 plants across zones', notes: 'Rinse bare roots before placing in pea gravel.' },
    ],
    materials: [
      { item: '45-mil EPDM Pond Liner (20x25 ft)', category: 'Liner & Filtration', quantity: '1 roll', estimatedCost: 460, supplierOrSource: 'Pond Supply' },
      { item: 'Geotextile Underlayment Blanket', category: 'Liner & Filtration', quantity: '500 sq ft', estimatedCost: 110, supplierOrSource: 'Landscape Depot' },
      { item: '3,000 GPH Pump & Flex PVC Plumbing Kit', category: 'Plumbing & Piping', quantity: '1 kit', estimatedCost: 295, supplierOrSource: 'Aquatic Store' },
      { item: 'River Pebbles & Coping Boulders', category: 'Soil & Substrate', quantity: '2 tons', estimatedCost: 340, supplierOrSource: 'Local Quarry' },
      { item: 'Native Marginal & Submerged Plants', category: 'Biological & Seeds', quantity: '20 pots', estimatedCost: 180, supplierOrSource: 'Native Nursery' },
    ],
    maintenanceTasks: [
      { title: 'Remove winter debris & restart bog pump', season: 'Spring', frequency: 'Seasonal startup', instructions: 'Net decayed leaves without disturbing overwintering silt larvae.', priority: 'High', targetMonth: 'April' },
      { title: 'Monitor evaporation & thin excess duckweed', season: 'Summer', frequency: 'Weekly', instructions: 'Top up using rainwater or dechlorinated tap water.', priority: 'Medium', targetMonth: 'July' },
      { title: 'Install leaf netting before canopy drop', season: 'Autumn', frequency: 'Once', instructions: 'Secure mesh above waterline to prevent anoxic muck buildup.', priority: 'High', targetMonth: 'October' },
    ],
    risks: [
      { title: 'Edge settling causes liner low-spot leak', description: 'Even a 1-inch sag drains water quickly into soil.', severity: 'High', status: 'Open', category: 'Construction', mitigation: 'Check entire rim with laser or water level before trimming liner.' },
      { title: 'Summer algae bloom during hot spell', description: 'Excess nutrients and direct sun accelerate string algae.', severity: 'Medium', status: 'Open', category: 'Biology', mitigation: 'Add fast-growing oxygenators and shade ≥50% of surface.' },
    ],
  },
  {
    id: 'tmpl_kitchen_garden',
    name: 'Permaculture Raised Bed Kitchen Guild',
    category: 'Garden & Agriculture',
    badge: 'Garden',
    description:
      'Modular cedar raised beds utilizing companion planting guilds with automated drip irrigation, organic composting, and vertical trellis netting.',
    dimensions: '4 beds @ 4x8 ft each (128 sq ft total)',
    environmentConditions: 'Full Sun (6+ hours)',
    primaryMedium: 'Aged cedar timber, organic worm compost, rich loam',
    isSeasonal: true,
    hardinessZoneOrClimate: 'Adaptable (Zone 4 - 10)',
    summary:
      'A high-yield, low-maintenance kitchen garden arranged in four 4x8 ft ergonomic cedar beds with wide mulched paths. Automated drip lines conserve moisture at the root zone, reducing foliar disease and weekly watering chores.',
    constructionGuide: [
      'Step 1: Stake four 4x8 ft footprints with 3 ft wheelbarrow-friendly pathways oriented north-south.',
      'Step 2: Lay cardboard weed barrier, assemble rot-resistant cedar corner brackets, and level frames.',
      'Step 3: Fill beds with balanced blend of screened topsoil, mature compost, and aeration amendment.',
      'Step 4: Install pressure-regulated drip manifold with shutoff valves per bed and battery hose timer.',
      'Step 5: Erect vertical trellises on north edges, mulch heavily with straw, and transplant companion guilds.',
    ],
    tipsAndPitfalls: [
      'Never build beds wider than 4 feet so you can reach the center from either side without compacting soil.',
      'Place tall trellised crops on the poleward side so they never shade shorter salad greens.',
      'Top-dress with 2 inches of compost every season instead of deep tilling.',
    ],
    components: [
      { name: '4x8 ft Modular Cedar Bed Frames', type: 'structural', primaryWindowOrPhase: 'Phase 2 - Assembly', secondaryWindowOrPhase: 'Phase 3 - Fill', maintenanceWindow: 'Annual corner check', specifications: 'Untreated Western Red Cedar, 11 in deep', spacingOrQuantity: '4 beds (128 sq ft)', notes: 'Avoid pressure-treated lumber for edible beds.' },
      { name: 'Pressure-Regulated Drip Irrigation Kit', type: 'hardware', primaryWindowOrPhase: 'Phase 4 - Irrigation', secondaryWindowOrPhase: 'Phase 5 - Testing', maintenanceWindow: 'Monthly emitter check', specifications: '15 PSI regulator, 1/4 in emitter line', spacingOrQuantity: '4 zoned shutoff valves', notes: 'Add Y-strainer filter at faucet.' },
      { name: 'Vertical A-Frame Trellis Panels', type: 'structural', primaryWindowOrPhase: 'Phase 5 - Planting', secondaryWindowOrPhase: 'Summer - Training', maintenanceWindow: 'Autumn cleanup', specifications: 'Galvanized cattle panel or cedar lattice', spacingOrQuantity: '2 panels (north beds)', notes: 'Anchor firmly against summer wind load.' },
    ],
    materials: [
      { item: '2x6 Untreated Cedar Boards (8 ft)', category: 'Lumber & Timber', quantity: '24 boards', estimatedCost: 340, supplierOrSource: 'Local Mill' },
      { item: 'Organic Compost & Topsoil Blend', category: 'Soil & Substrate', quantity: '4 cubic yd', estimatedCost: 260, supplierOrSource: 'Bulk Landscape Supply' },
      { item: 'Drip Irrigation Timer & Emitter Kit', category: 'Plumbing & Piping', quantity: '1 kit', estimatedCost: 115, supplierOrSource: 'Garden Center' },
      { item: 'Heirloom Seed & Seedling Starter Pack', category: 'Biological & Seeds', quantity: '1 bundle', estimatedCost: 65, supplierOrSource: 'Seed Co-op' },
      { item: 'Woodchip Pathway Mulch', category: 'Soil & Substrate', quantity: '2 cubic yd', estimatedCost: 80, supplierOrSource: 'Arborist / Depot' },
    ],
    maintenanceTasks: [
      { title: 'Top-dress beds with compost & flush drip lines', season: 'Spring', frequency: 'Seasonal startup', instructions: 'Check timer batteries and verify even emitter flow.', priority: 'High', targetMonth: 'March' },
      { title: 'Prune suckers, tie vines & refresh mulch', season: 'Summer', frequency: 'Weekly', instructions: 'Maintain airflow through tomato and squash canopies.', priority: 'Medium', targetMonth: 'July' },
      { title: 'Sow cover crop & drain irrigation timer', season: 'Autumn', frequency: 'Winterization', instructions: 'Remove timer indoors before first hard freeze.', priority: 'High', targetMonth: 'October' },
    ],
    risks: [
      { title: 'Late spring frost damages tender seedlings', description: 'Nighttime dips below 0°C kill young tomatoes and peppers.', severity: 'High', status: 'Open', category: 'Weather', mitigation: 'Keep frost fleece hoops ready and watch 7-day frost alerts.' },
      { title: 'Clogged drip emitters mid-summer', description: 'Sediment or hard water minerals restrict flow unevenly.', severity: 'Low', status: 'Open', category: 'Irrigation', mitigation: 'Flush inline filter monthly and unscrew end caps.' },
    ],
  },
  {
    id: 'tmpl_rainwater_harvest',
    name: 'Rainwater Harvesting & Multi-Stage Filtration',
    category: 'Rainwater & Greywater',
    badge: 'Water',
    description:
      'A 1,500-gallon gravity-fed roof catchment system with first-flush diverter, vortex pre-filter, sediment cascade, and 12V pressure pump.',
    dimensions: '3x 500-gallon food-grade IBC totes on reinforced plinth',
    environmentConditions: 'Sheltered wall adjacent to roof guttering',
    primaryMedium: 'Food-grade polyethylene tanks, 3-inch PVC piping, sediment filters',
    isSeasonal: true,
    hardinessZoneOrClimate: 'Freeze-Protected Temperate / Semi-Arid',
    summary:
      'A scalable roof-fed rainwater storage array built around three manifolded IBC totes wrapped against UV algae growth. First-flush diversion strips bird droppings and pollen before clean water enters the linked tanks.',
    constructionGuide: [
      'Step 1: Verify roof area yield, select shaded level location, and build compacted block plinth.',
      'Step 2: Fit gutter leaf guards and mount downspout vortex leaf eater and 20-gal first-flush chamber.',
      'Step 3: Manifold three opaque-wrapped IBC totes with bottom equalization valves and screened overflow.',
      'Step 4: Plumb dual-stage sediment filter housing and optional 12V solar booster pump to hose bib.',
      'Step 5: Leak-test all bulkheads, label non-potable taps, and commission freeze drain valves.',
    ],
    tipsAndPitfalls: [
      'Never leave clear IBC totes uncovered in sunlight—algae will bloom inside within weeks.',
      'Always size the overflow pipe at least as large as the combined inlet pipe diameter.',
      'Plan plinth load capacity carefully: 1,500 gallons of water weighs over 12,500 lbs (5.6 tonnes).',
    ],
    components: [
      { name: 'Food-Grade IBC Storage Totes (UV-Wrapped)', type: 'hardware', primaryWindowOrPhase: 'Phase 3 - Placement', secondaryWindowOrPhase: 'Phase 3 - Manifold', maintenanceWindow: 'Annual sediment check', specifications: '3x 275-500 gal HDPE, steel cage', spacingOrQuantity: '3 linked reservoirs', notes: 'Elevate ≥18 in for usable gravity head.' },
      { name: 'First-Flush Vortex Diverter', type: 'hardware', primaryWindowOrPhase: 'Phase 2 - Intake', secondaryWindowOrPhase: 'Phase 5 - Calibration', maintenanceWindow: 'Monthly drain check', specifications: '4 in PVC, slow-drip reset orifice', spacingOrQuantity: '1 per downspout', notes: 'Clean ball seat after heavy pollen events.' },
      { name: 'Dual-Stage Sediment Filter & 12V Pump', type: 'electrical', primaryWindowOrPhase: 'Phase 4 - Delivery', secondaryWindowOrPhase: 'Phase 5 - Testing', maintenanceWindow: 'Semi-annual cartridge swap', specifications: '50-micron + 5-micron spun poly', spacingOrQuantity: '1 skid assembly', notes: 'Include union fittings for quick winter removal.' },
    ],
    materials: [
      { item: 'Food-Grade IBC Totes + UV Tarps', category: 'Plumbing & Piping', quantity: '3 units', estimatedCost: 480, supplierOrSource: 'Ag Supply' },
      { item: 'Concrete Blocks & Compacted Gravel Base', category: 'Lumber & Timber', quantity: '1 lot', estimatedCost: 220, supplierOrSource: 'Masonry Depot' },
      { item: 'First-Flush Diverter & Leaf Eater Kit', category: 'Plumbing & Piping', quantity: '1 set', estimatedCost: 135, supplierOrSource: 'Rainwater Supply' },
      { item: '3" PVC Manifold, Bulkheads & Ball Valves', category: 'Plumbing & Piping', quantity: '1 lot', estimatedCost: 195, supplierOrSource: 'Plumbing Supply' },
      { item: '12V On-Demand Pump & Dual Filter Housing', category: 'Electrical & Solar', quantity: '1 kit', estimatedCost: 165, supplierOrSource: 'Pump Store' },
    ],
    maintenanceTasks: [
      { title: 'Clean gutter screens & first-flush drip valve', season: 'Spring', frequency: 'Monthly', instructions: 'Flush bottom silt cap and inspect mosquito mesh.', priority: 'High', targetMonth: 'April' },
      { title: 'Replace sediment filter cartridges', season: 'Summer', frequency: 'Semi-annual', instructions: 'Release pressure before opening filter sumps.', priority: 'Medium', targetMonth: 'August' },
      { title: 'Bypass downspouts & drain pump before freeze', season: 'Autumn', frequency: 'Winterization', instructions: 'Leave manifold valves half-open to protect brass seals.', priority: 'High', targetMonth: 'November' },
    ],
    risks: [
      { title: 'Plinth settlement under full water weight', description: 'Soft soil shifts under >5 tonnes, stressing PVC manifolds.', severity: 'Critical', status: 'Open', category: 'Structural', mitigation: 'Use compacted crushed rock base and flexible union couplings.' },
      { title: 'Mosquito breeding in overflow gap', description: 'Unscreened vents invite larvae within days.', severity: 'Medium', status: 'Open', category: 'Health', mitigation: 'Fit stainless insect mesh across every vent and overflow pipe.' },
    ],
  },
];

export function instantiateProjectFromTemplate(
  template: ProjectTemplateDefinition,
  overrides?: { location?: string; timezone?: string; hemisphere?: 'Northern' | 'Southern'; includeBudget?: boolean }
): Project {
  const nowIso = new Date().toISOString();
  const todayIso = toLocalIsoDate(new Date());
  const trackCosts = overrides?.includeBudget !== false;
  const detectedTz = overrides?.timezone || (() => {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
  })();
  const isSouthTz = ['Africa/Johannesburg', 'Australia', 'America/Sao_Paulo', 'America/Buenos_Aires', 'Pacific/Auckland', 'Africa/Cape_Town'].some((t) =>
    detectedTz.includes(t)
  );
  const hemisphere = overrides?.hemisphere || (isSouthTz ? 'Southern' : 'Northern');
  const location = overrides?.location || detectedTz.split('/').pop()?.replace(/_/g, ' ') || 'Local Climate';

  const idSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const components: ProjectComponent[] = template.components.map((c, idx) => ({
    ...c,
    id: `c-${idx + 1}-${idSuffix}`,
    isReadyOrInstalled: false,
  }));
  const materials: MaterialItem[] = template.materials.map((m, idx) => ({
    ...m,
    id: `m-${idx + 1}-${idSuffix}`,
    estimatedCost: trackCosts ? m.estimatedCost : 0,
    purchased: false,
  }));
  const maintenanceTasks: MaintenanceTask[] = template.maintenanceTasks.map((t, idx) => ({
    ...t,
    id: `t-${idx + 1}-${idSuffix}`,
    completed: false,
    status: 'todo',
  }));

  const draft: Project = {
    id: `proj_${idSuffix}`,
    name: template.name,
    category: template.category,
    description: template.description,
    location,
    timezone: detectedTz,
    hemisphere,
    hardinessZoneOrClimate: template.hardinessZoneOrClimate,
    dimensions: template.dimensions,
    environmentConditions: template.environmentConditions,
    primaryMedium: template.primaryMedium,
    isSeasonal: template.isSeasonal,
    createdAt: nowIso,
    updatedAt: nowIso,
    summary: template.summary,
    constructionGuide: [...template.constructionGuide],
    tipsAndPitfalls: [...template.tipsAndPitfalls],
    components,
    plants: components,
    materials,
    maintenanceTasks,
    expenses: [],
    layout: createDefaultLayout(template.dimensions),
    budgetConfig: createDefaultBudgetConfig(trackCosts),
    citations: [],
    ideas: [],
    workPhotos: [],
  };

  const timeline = createDefaultTimeline(draft, { leadOffsetDays: -3 });
  const risks: ProjectRisk[] = template.risks.map((r, idx) => ({
    ...r,
    id: `risk-${idx + 1}-${idSuffix}`,
    dueDate: addDaysIso(todayIso, 14 + idx * 14),
    linkedMilestoneId: timeline.items[idx]?.id,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  return {
    ...draft,
    timeline,
    risks,
  };
}

export function duplicateProject(
  source: Project,
  options: { resetProgress?: boolean; customName?: string } = {}
): Project {
  const { resetProgress = true, customName } = options;
  const nowIso = new Date().toISOString();
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const compIdMap = new Map<string, string>();
  const matIdMap = new Map<string, string>();
  const taskIdMap = new Map<string, string>();
  const ganttIdMap = new Map<string, string>();

  const components: ProjectComponent[] = (source.components || source.plants || []).map((c, idx) => {
    const newId = `c-${idx + 1}-${suffix}`;
    compIdMap.set(c.id, newId);
    return {
      ...c,
      id: newId,
      isReadyOrInstalled: resetProgress ? false : c.isReadyOrInstalled,
    };
  });

  const materials: MaterialItem[] = (source.materials || []).map((m, idx) => {
    const newId = `m-${idx + 1}-${suffix}`;
    matIdMap.set(m.id, newId);
    return {
      ...m,
      id: newId,
      purchased: resetProgress ? false : m.purchased,
    };
  });

  const maintenanceTasks: MaintenanceTask[] = (source.maintenanceTasks || []).map((t, idx) => {
    const newId = `t-${idx + 1}-${suffix}`;
    taskIdMap.set(t.id, newId);
    return {
      ...t,
      id: newId,
      completed: resetProgress ? false : t.completed,
      status: resetProgress ? 'todo' : t.status,
    };
  });

  const layoutMarkers: LayoutMarker[] = (source.layout?.markers || []).map((lm, idx) => ({
    ...lm,
    id: `lm-${idx + 1}-${suffix}`,
    componentId: lm.componentId ? compIdMap.get(lm.componentId) : undefined,
  }));

  if (source.timeline?.items) {
    source.timeline.items.forEach((item, idx) => {
      ganttIdMap.set(item.id, `gi-${idx + 1}-${suffix}`);
    });
  }

  const timelineItems: GanttItem[] = (source.timeline?.items || []).map((item) => ({
    ...item,
    id: ganttIdMap.get(item.id) || `gi-${suffix}`,
    progress: resetProgress ? 0 : item.progress,
    dependencyIds: (item.dependencyIds || [])
      .map((depId) => ganttIdMap.get(depId))
      .filter((id): id is string => Boolean(id)),
    linkedComponentId: item.linkedComponentId ? compIdMap.get(item.linkedComponentId) : undefined,
    linkedTaskId: item.linkedTaskId ? taskIdMap.get(item.linkedTaskId) : undefined,
  }));

  const risks: ProjectRisk[] = (source.risks || []).map((r, idx) => ({
    ...r,
    id: `risk-${idx + 1}-${suffix}`,
    status: resetProgress ? 'Open' : r.status,
    linkedMilestoneId: r.linkedMilestoneId ? ganttIdMap.get(r.linkedMilestoneId) : undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  }));

  const expenses: ExpenseEntry[] = resetProgress
    ? []
    : (source.expenses || []).map((e, idx) => ({
        ...e,
        id: `exp-${idx + 1}-${suffix}`,
        materialId: e.materialId ? matIdMap.get(e.materialId) : undefined,
      }));

  return {
    ...source,
    id: `proj_${suffix}`,
    name: customName?.trim() || `${source.name} (Copy)`,
    createdAt: nowIso,
    updatedAt: nowIso,
    constructionGuide: [...(source.constructionGuide || [])],
    tipsAndPitfalls: [...(source.tipsAndPitfalls || [])],
    components,
    plants: components,
    materials,
    maintenanceTasks,
    expenses,
    risks,
    layout: source.layout ? { ...source.layout, markers: layoutMarkers } : undefined,
    timeline: source.timeline ? { ...source.timeline, items: timelineItems } : undefined,
    budgetConfig: source.budgetConfig ? { ...source.budgetConfig, dismissedAlertKeys: [] } : createDefaultBudgetConfig(),
    citations: (source.citations || []).map((c) => ({ ...c })),
    ideas: (source.ideas || []).map((i) => ({ ...i, tags: [...(i.tags || [])] })),
    researchDocs: (source.researchDocs || []).map((doc) => ({
      ...doc,
      tags: [...(doc.tags || [])],
      criteria: [...(doc.criteria || [])],
      sections: (doc.sections || []).map((s) => ({
        ...s,
        ...(s.bullets ? { bullets: [...s.bullets] } : {}),
      })),
    })),
    workPhotos: resetProgress ? [] : (source.workPhotos || []).map((p) => ({ ...p })),
  };
}
