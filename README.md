# Geographic Zoning Based on Long-Term Precipitation Metrics 🌦️

This repository contains a workflow implemented in **Google Earth Engine (GEE) JavaScript** for performing **geographic zoning (clustering)** over **Brazil** using long-term precipitation data. This process is a common approach in eco-climatic or edaphic (soil-related) zone mapping, where large-scale spatial units are defined by their underlying climatic drivers.

The workflow uses the **NASA GPM IMERG V7 monthly precipitation** product as its input.

---

## 📂 Project Structure

The project is executed in three sequential steps, with each script building upon the output of the previous one.

| File Name | Description | Output/Next Step |
| :--- | :--- | :--- |
| `1_generate_precipitation_featurespace.js` | **Feature Generation**: Calculates long-term monthly **mean** and **standard deviation** from precipitation rate ($\text{mm/hr}$) to total monthly precipitation ($\text{mm/month}$), creating a multi-band "featurespace" image. | Exported GEE Asset: `precipitation_metrics_edafoZones_br_v3` (Multi-band image) |
| `2_pca_over_precipitation_featurespace.js` | **Dimensionality Reduction**: Applies **Principal Component Analysis (PCA)** to the 27-band featurespace to decorrelate the data and select the most significant components (e.g., 95% or 99% of variance). | Exported GEE Asset: `PCA_edafoZones_precip_27bands_br_v2` (PCA image) |
| `3_pca_kmeans_cluster_analysis.js` | **Clustering & Smoothing**: Performs **K-Means clustering** on the PCA bands to define 14 geographic zones and applies a post-processing **focal mode filter** for spatial smoothing. | Exported Drive Files (TIF): Raw and smoothed cluster maps for both 95% and 99% variance PC sets. |

---

## 1. `1_generate_precipitation_featurespace.js`

This script prepares the necessary input data, which consists of long-term precipitation statistics for each month, serving as the **feature space** for the zoning analysis.

### Key Operations

1.  **Unit Conversion and Leap Year Correction**:
    * A key function, `cal_preciptation`, converts the GPM input from precipitation rate ($\text{mm/hr}$) to total monthly precipitation ($\text{mm/month}$).
    * The conversion factor (hours in a month) is dynamically calculated, including a check for **leap years** to correctly handle February's 29-day total.

2.  **Long-Term Metrics**:
    * The script iterates through the 12 calendar months.
    * For each month, it calculates the **long-term mean** (`precipitaion_mean_mX`) and **long-term standard deviation** (`precipitaion_stdDev_mX`) across all years available in the GPM collection.
    * **Seasonality Metrics**: It calculates additional bands to summarize yearly variation, such as the standard deviation across the 12 monthly means (`precipitaion_m_stdDev`), which is a proxy for **seasonality**.

3.  **Output**: The final multi-band image (24 monthly bands plus summary bands for a total of 27 bands) is clipped to the Brazilian boundary and **exported as a GEE Asset**.

---

## 2. `2_pca_over_precipitation_featurespace.js`

The high dimensionality of the 27-band image is reduced using **PCA** to eliminate redundant information, reduce noise, and ensure that the clustering is performed on statistically independent (uncorrelated) variables.

### Key Operations

1.  **Preprocessing**: The input image is **mean-centered** by subtracting the global mean of each band across the study area. This is a required pre-processing step for PCA.

2.  **Principal Component Analysis**:
    * The `getPrincipalComponents` function performs the core PCA steps:
        * Calculation of the **covariance matrix**.
        * **Eigen analysis** to find eigenvalues and eigenvectors.
    * The script calculates and prints the **percentage and cumulative variance explained** by each component.
    * The mean-centered image is multiplied by the eigenvectors to create the new **Principal Component (PC) bands**.

3.  **Output**: The image containing all PC bands, which are normalized by the standard deviation of each component, is **exported as a GEE Asset** for clustering.

---

## 3. `3_pca_kmeans_cluster_analysis.js`

This script takes the dimension-reduced PCA image and applies unsupervised classification to group the landscape into homogeneous zones.

### Configuration Parameters

| Variable | Value | Description |
| :--- | :--- | :--- |
| `nb_cluesters` | `14` | The predefined number of zones (climatic/edaphic units) to create. |
| `nb_samples` | `25000` | The number of pixels randomly sampled for K-Means training. |
| `smooth_radius` | `5` | Radius (in pixels) for the final smoothing filter. |

### Key Operations

1.  **PC Selection**: The script creates two cluster maps for comparison based on the variance explained:
    * **95% Variance**: Using the top 5 PCs (`pc1` to `pc5`).
    * **99% Variance**: Using the top 13 PCs (`pc1` to `pc13`).

2.  **K-Means Training and Classification**:
    * The **Weka K-Means clusterer** is trained using the sampled training data for both the 95% and 99% PC sets.
    * The trained clusterer is applied to the full image to assign a cluster ID (1-14) to every pixel.

3.  **Post-Processing**:
    * A **focal mode filter** (`focalMode`) with a radius of 5 pixels and 1 iteration is applied to the cluster maps. This step removes "salt-and-pepper" noise to create more spatially coherent zones.

4.  **Export**: The raw and smoothed cluster images for both the 95% and 99% PC sets are **exported to Google Drive** (folder `edafoZones_br_v2`).
