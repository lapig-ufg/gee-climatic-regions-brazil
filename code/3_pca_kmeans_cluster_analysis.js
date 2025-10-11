// ====================================================================================
// === CONFIGURATION PARAMETERS ===
// ====================================================================================

// Declare variables that will be defined later.
var region, pcImage;

// --- Clustering & Smoothing Parameters ---
var nb_cluesters = 14;      // The number of clusters (climatic zones) to create.
var smooth_radius = 5;      // The radius in pixels for the smoothing filter.
var nb_it = 1;              // The number of times to apply the smoothing filter.
var nb_samples = 25000;     // The number of pixels to sample for training the clusterer.

// --- Export Parameter ---
var output_folder = 'edafoZones_br_v2'; // The name of the Google Drive folder for exports.


// ====================================================================================
// === DATA LOADING & PREPARATION ===
// ====================================================================================

// Region of Interest: Load the feature collection for Brazil's boundaries.
var region = ee.FeatureCollection('users/vieiramesquita/BR_UF_2019');

// Define lists of Principal Component (PC) bands to use for clustering.
// Using fewer components (like 95%) is faster and can reduce noise.
// Using more components (like 99%) retains more of the original data's variability.
var bands_99 = ['pc1','pc2','pc3','pc4','pc5','pc6','pc7','pc8','pc9','pc10','pc11','pc12','pc13']; // Bands explaining 99% of the variance.
var bands_95 = ['pc1','pc2','pc3','pc4','pc5']; // Bands explaining 95% of the variance.

// Load the PCA image asset that was created in the previous script.
pcImage = ee.Image('projects/ee-vieiramesquita/assets/EdafoZones/PCA_edafoZones_precip_27bands_br_v2');

// Create a version of the image with the top 13 PCs (99% variance).
var pcImage_99 = pcImage.select(bands_99);

// Re-assign the main pcImage variable to use only the top 5 PCs (95% variance).
pcImage = pcImage.select(bands_95);

// Create copies of the images for clustering. This is redundant but harmless.
var res_pcImage = pcImage;
var res_pcImage_99 = pcImage_99;

// Define the map scale, which corresponds to the ~11km resolution of the source data.
var scale = 11131.949079327358;

// Print the images to the console to verify band selection.
print('PC Image (95% variance bands):', pcImage);
print('PC Image (99% variance bands):', pcImage_99);


// ====================================================================================
// === CLUSTERING ===
// ====================================================================================

// --- 1. Create Training Data ---
// Randomly sample pixels from the images to create training datasets.
// The clustering algorithm will analyze these samples to define the clusters.
var training = pcImage.sample({
  region: region,
  scale: scale,
  numPixels: nb_samples
});

var training99 = pcImage_99.sample({
  region: region,
  scale: scale,
  numPixels: nb_samples
});

// --- 2. Train the Clusterer ---
// Instantiate and train the Weka K-Means clustering algorithm.
// The `train()` method analyzes the training data to find the center of each of the 14 clusters.
var clusterer = ee.Clusterer.wekaKMeans({nClusters: nb_cluesters, init: 0, seed: 10}).train(training);
var clusterer_99 = ee.Clusterer.wekaKMeans({nClusters: nb_cluesters, init: 0, seed: 10}).train(training99);

// --- 3. Classify the Image ---
// Apply the trained clusterer to the entire image. Each pixel is assigned to the nearest cluster.
// The result is an image where pixel values are the cluster ID (0-13).
// `.toByte().add(1)` converts data type and shifts IDs to be 1-14.
var result = res_pcImage.cluster(clusterer).toByte().add(1);
var result99 = res_pcImage_99.cluster(clusterer_99).toByte().add(1);


// ====================================================================================
// === POST-PROCESSING & VISUALIZATION ===
// ====================================================================================

// --- 4. Smooth the Results ---
// Apply a focal mode filter to remove "salt-and-pepper" noise and smooth cluster boundaries.
// It replaces each pixel with the most common value in its neighborhood.
var result_smoothing = result99.focalMode({
  radius: smooth_radius,
  kernelType: "circle",
  units: "pixels",
  iterations: nb_it,
});

var result_smoothing_95 = result.focalMode({
  radius: smooth_radius,
  kernelType: "circle",
  units: "pixels",
  iterations: nb_it,
});

// --- 5. Display on Map ---
// Display the clusters with random colors for visual inspection.
Map.addLayer(res_pcImage_99.clip(region), {bands:['pc3','pc2','pc1'], min: -2, max: 2}, 'PCA_3-2-1_COMP');
Map.addLayer(result.toByte().randomVisualizer().clip(region), {}, 'clusters 95%', true);
Map.addLayer(result99.toByte().randomVisualizer().clip(region), {}, 'clusters 99%', false); // Turned off by default
Map.addLayer(result_smoothing.toByte().randomVisualizer().clip(region), {}, 'smooth clusters 99%', true);


// ====================================================================================
// === EXPORT RESULTS ===
// ====================================================================================

// Set up tasks to export the raw and smoothed cluster maps to Google Drive.
// File names are generated dynamically from the configuration parameters.
Export.image.toDrive({
  image: result99.toByte(),
  description: 'edafoZones_br_cluster_99v' + nb_cluesters + 'c_PR',
  folder: output_folder,
  region: region.geometry().bounds(),
  scale: scale,
  maxPixels: 1e13,
});

Export.image.toDrive({
  image: result_smoothing.toByte(),
  description: 'edafoZones_br_cluster_99v_r' + smooth_radius + '_circle_' + nb_it + 'it_' + nb_cluesters + 'c_PR',
  folder: output_folder,
  region: region.geometry().bounds(),
  scale: scale,
  maxPixels: 1e13,
});

Export.image.toDrive({
  image: result.toByte(),
  description: 'edafoZones_br_cluster_95v' + nb_cluesters + 'c_PR',
  folder: output_folder,
  region: region.geometry().bounds(),
  scale: scale,
  maxPixels: 1e13,
});

Export.image.toDrive({
  image: result_smoothing_95.toByte(),
  description: 'edafoZones_br_cluster_95v_r' + smooth_radius + '_circle_' + nb_it + 'it_' + nb_cluesters + 'c_PR',
  folder: output_folder,
  region: region.geometry().bounds(),
  scale: scale,
  maxPixels: 1e13,
});