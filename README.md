# CloudOps Optimizer: Multi-Cloud Cost & Carbon Optimization Dashboard

**CloudOps Optimizer** is an interactive, web-based simulation platform designed as a final year academic project in **Cloud Computing**. It focuses on solving two major real-world cloud challenges: **Cloud Financial Operations (FinOps)** and **Green Cloud Computing (Sustainability)**.

The system allows users to simulate a multi-cloud environment (AWS, GCP, and Microsoft Azure) to track running instances, evaluate usage telemetry, identify underutilization waste, and execute cost/carbon optimization recommendations.

---

## 🌟 Key Project Features

1. **Multi-Cloud Inventory Tracker**: A unified portal displaying active virtual machines, database instances, and storage volumes running globally across AWS, Azure, and GCP.
2. **FinOps Cost Optimization (Right-sizing & Deletion)**: Detects idle databases, underutilized computing nodes (CPU < 15%), and unattached storage volumes. Recommends target configurations to reduce costs.
3. **Green Computing Carbon Footprint Engine**:
   - Calculates real-time carbon footprints (MT CO2e/month) for each instance based on power usage (Watts) and regional power grid energy mixes.
   - Evaluates high-emission grids (e.g., coal-heavy regions like N. Virginia) versus low-carbon grids (e.g., hydro/solar-powered regions like Oregon).
4. **Interactive Simulation Controls**:
   - **Workload traffic slider**: Mimics server traffic fluctuations, adjusting CPU loads, scaling costs, and triggering auto-scaling actions (spawning/terminating instances) dynamically.
   - **Spot Pricing Policy Toggle**: Simulates spot pricing savings (up to 70% cheaper compute) with fault-tolerant workload considerations.
   - **Carbon-Aware Eco-Routing Switch**: Dynamically shifts batch computing operations to regions with lower carbon intensity grid mixes in real time.
5. **Real-time Telemetry Visualization**: Embedded dynamic charts (powered by Chart.js) that display monthly spend by cloud provider and carbon intensity indexes per region.

---

## 📂 Project Architecture

The application is structured as a client-side web application leveraging:
- **Structure**: Semantic HTML5 markup, incorporating FontAwesome icons and the premium 'Outfit' & 'Inter' Google Font styles.
- **Styling**: Modern, responsive CSS Grid/Flexbox styling featuring glassmorphism backdrops, vibrant provider color palettes (AWS, GCP, Azure, Eco-Green), custom scrollbars, and fluid animations for transitions, autoscaling, and element updates.
- **Logic**: A core state machine in vanilla JavaScript that calculates resource costs, dynamically models electrical consumption curves, computes carbon outputs, scans resources for alerts, and updates live telemetry charts.

---

## 🚀 How to Run the Project Locally

The project is built entirely on standard frontend technologies, meaning it runs directly in the browser with **no backend database configuration or framework dependencies** required.

### Method 1: Local File Execution
1. Download or clone this directory.
2. Double-click the `index.html` file to open it in any modern browser (Chrome, Edge, Firefox, Safari).

### Method 2: Local Development Server (Recommended)
To enable fast hot-reloads and smooth font/icon deliveries, run the project through a light static server:
```bash
# Using Python
python -m http.server 8000

# Using Node.js (npx)
npx http-server .
```
Then, navigate to `http://localhost:8000` in your web browser.

---

## 📚 Academic Context & Learning Outcomes

This project demonstrates comprehension of key cloud computing concepts:
- **Cloud Elasticity & Autoscaling**: Illustrated by the automated scaling up/down of virtual machines under peak traffic loads.
- **FinOps Framework**: Applying cost optimization rules to decrease monthly spending.
- **Grid Carbon Intensity Metrics**: Understanding that computational location matters; server placement in low-emission regions reduces carbon offsets.
- **Multi-Cloud Integrations**: Comparing instance sizing nomenclature and billing models between major hyperscalers.
