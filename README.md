# Geographic Zoning Based on Long-Term Precipitation Metrics 🌦️

This repository contains a workflow implemented in **Google Earth Engine (GEE) JavaScript** for performing **geographic zoning (clustering)** over **Brazil** using long-term precipitation data. This process is a common approach in eco-climatic or edaphic (soil-related) zone mapping, where large-scale spatial units are defined by their underlying climatic drivers.

The workflow uses the **NASA GPM IMERG V7 monthly precipitation** product as its input.

**Workflow**
1. Generate precipitation feature space  
2. Perform PCA on precipitation metrics  
3. Cluster the PCA results into edaphoclimatic zones

---

![GPM/PCA/CLUSTER](top.png)

## 🧭 Overview of Scripts

### 1️⃣ `1_generate_precipitation_featurespace.js`

**Purpose**  
Generates long-term precipitation statistics (monthly mean, monthly standard deviation, percentiles, seasonality) using NASA’s GPM IMERG monthly product.

**Key Steps**
- Load **NASA/GPM_L3/IMERG_MONTHLY_V07** (precipitation rate in mm/hr).
- Convert rate (mm/hr) to **total monthly precipitation (mm/month)** using hours-per-month coefficients (accounts for leap years).
- Compute for each month:
  - Long-term **monthly mean** (`precipitaion_mean_m1`, ..., `precipitaion_mean_m12`)
  - Long-term **monthly std. dev.** (`precipitaion_stdDev_m1`, ..., `precipitaion_stdDev_m12`)
- Compute summary bands:
  - **Seasonality** (`precipitaion_m_stdDev`) — std. dev. across the 12 monthly means
  - **Percentile range** (`precipitaion_m_p1`, `precipitaion_m_p99`)
- Clip to Brazil (user asset `users/vieiramesquita/BR_UF_2019`) and export to a GEE Asset.

**Output**
- Asset: `projects/ee-vieiramesquita/assets/EdafoZones/precipitation_metrics_edafoZones_br_v3`

**Example visualization**
```javascript
Map.addLayer(precip_metrics.select(11), precipitationVis);
```

**Export settings**
- Region: Brazil (bounding box of `BR_UF_2019`)
- CRS: `EPSG:4326`
- Scale: native GPM resolution
- maxPixels: `1e13`

---

### 2️⃣ `2_pca_over_precipitation_featurespace.js`

**Purpose**  
Perform Principal Component Analysis (PCA) on the precipitation feature image (from Step 1) to reduce dimensionality and extract dominant spatial patterns of precipitation variability.

**Key Steps**
- Load precipitation metrics asset from Step 1.
- Mean-center every band (necessary preprocessing for PCA).
- Compute band-to-band covariance matrix (using `ee.Reducer.centeredCovariance()`).
- Perform eigen decomposition to obtain eigenvalues and eigenvectors.
- Compute percentage of variance explained by each principal component and cumulative variance.
- Project the original data into PCA space to create normalized principal component bands (`pc1`, `pc2`, `pc3`, ...), normalized by the component standard deviations.

**Visualization examples**
```javascript
Map.addLayer(pcImage, {bands:['pc3','pc2','pc1'], min: -2, max: 2}, 'PCA_3-2-1_COMP');
Map.addLayer(pcImage, {bands:['pc1','pc3','pc5'], min: -2, max: 2}, 'PCA_1-3-5_COMP');
```

**Output**
- Asset: `projects/ee-vieiramesquita/assets/EdafoZones/PCA_edafoZones_precip_27bands_br_v2`

**Export settings**
- Region: Brazil
- Scale: native GPM resolution
- maxPixels: `1e13`

---

### 3️⃣ `3_pca_kmeans_cluster_analysis.js`

**Purpose**  
Use K-Means clustering on PCA-transformed data to produce edaphoclimatic/climatic zones for Brazil.

**Main configurable parameters**
| Parameter | Description | Default |
|---|---:|---|
| `nb_cluesters` | Number of clusters (climatic zones) | `14` |
| `smooth_radius` | Radius for focal-mode smoothing (pixels) | `5` |
| `nb_it` | Number of smoothing iterations | `1` |
| `nb_samples` | Number of pixels sampled to train clusterer | `25000` |
| `output_folder` | Google Drive folder name for exports | `"edafoZones_br_v2"` |

**Key Steps**
- Load PCA asset from Step 2.
- Choose top PCs for clustering (examples provided: `bands_95` uses first 5 PCs ≈ 95% variance; `bands_99` uses first 13 PCs ≈ 99% variance).
- Sample random pixels to build a training table for the clusterer.
- Train `ee.Clusterer.wekaKMeans` with `nClusters = nb_cluesters`.
- Classify the entire PCA image and add 1 to cluster IDs (`1..nb_cluesters`) for readability.
- Apply focal-mode smoothing to reduce salt-and-pepper noise.
- Visualize clusters (random visualizer) and export raw & smoothed cluster maps to Google Drive.

**Example visualization**
```javascript
Map.addLayer(result.toByte().randomVisualizer().clip(region), {}, 'Clusters 95%');
Map.addLayer(result_smoothing.toByte().randomVisualizer().clip(region), {}, 'Smoothed Clusters 99%');
```

**Exports**
- Multiple PNG/TIFF exports to Google Drive with dynamically generated names, e.g.:
  - `edafoZones_br_cluster_95v14c_PR`
  - `edafoZones_br_cluster_99v_r5_circle_1it_14c_PR`

**Export settings**
- Folder: `edafoZones_br_v2`
- Region: Brazil
- Scale: ~11131.95 m (≈ native GPM resolution used in the scripts)
- maxPixels: `1e13`

---

## 🧩 Data Sources

| Dataset | Description | Provider / Location |
|---|---|---|
| `NASA/GPM_L3/IMERG_MONTHLY_V07` | Monthly precipitation rate (mm/hr) | NASA GPM (Earth Engine) |
| `users/vieiramesquita/BR_UF_2019` | Brazilian state boundaries (used to clip region) | User asset in Earth Engine |

---

## 📦 Workflow Summary

```mermaid
flowchart LR
    A[GPM IMERG Monthly Data] --> B[Generate Precipitation Metrics]
    B --> C[Export: precipitation_metrics_edafoZones_br_v3]
    C --> D[PCA on Precipitation Metrics]
    D --> E[Export: PCA_edafoZones_precip_27bands_br_v2]
    E --> F[K-Means Clustering]
    F --> G[Export: Cluster Maps to Drive]
```

---

## 🛠️ Requirements

- Google Earth Engine account (sign up at https://earthengine.google.com if needed)
- Access to the user asset `users/vieiramesquita/BR_UF_2019` (or replace with your own Brazil boundary)
- Scripts executed in the **Earth Engine Code Editor** (`https://code.earthengine.google.com`)
- Sufficient export quotas and Google Drive permissions for large exports

---

## 🚀 Getting Started (step-by-step)

1. Clone or copy the three JavaScript files to your machine.
2. Open the Earth Engine Code Editor: https://code.earthengine.google.com
3. Create a new script and paste the contents of `1_generate_precipitation_featurespace.js`.  
   - Run the script. Inspect the layers and check the Console for printed band names.
   - Start the export task in the Tasks tab to create `precipitation_metrics_edafoZones_br_v3` (or modify the `assetId` to your project).
4. After the precipitation asset is exported and available, open `2_pca_over_precipitation_featurespace.js`.
   - Make sure the `ee.Image('projects/.../precipitation_metrics_edafoZones_br_v3')` path matches your exported asset.
   - Run the script and start the PCA export task (to produce `PCA_edafoZones_precip_27bands_br_v2`).
5. Once PCA asset is ready, open `3_pca_kmeans_cluster_analysis.js`.
   - Check/adjust parameters (`nb_cluesters`, `nb_samples`, smoothing, `output_folder`) as needed.
   - Run the script, inspect the clustering layers, and start the Drive export tasks in the Tasks tab.
6. Download results from your Google Drive (or access exported assets in Earth Engine as needed).

---

## 📊 Expected Results

- A multi-band precipitation metrics image summarizing long-term monthly means & variability across Brazil.
- A PCA image (bands `pc1..pcN`) showing major precipitation variability axes.
- Cluster maps (raw and smoothed) that partition Brazil into `nb_cluesters` edaphoclimatic zones.

---

## 🧾 Citation & Acknowledgements

If you use these scripts or derived products in publications, please cite:
- NASA GPM IMERG dataset and the Google Earth Engine platform.
- Acknowledge that the Brazil boundary is a user asset (`users/vieiramesquita/BR_UF_2019`) unless you replace it.

---

## 📂 Repository Structure

```
├── 1_generate_precipitation_featurespace.js
├── 2_pca_over_precipitation_featurespace.js
├── 3_pca_kmeans_cluster_analysis.js
└── README.md
```

---

## 🧑‍💻 Author

**Vinícius Mesquita**  
- Research Assistant at Remote Sensing and GIS Lab - LAPIG/UFG/Brazil
- Google Developer Expert - Earth Engine
- PhD Candidate in Environmental Science at Universidade Federal de Goiás - UFG/Brazil
