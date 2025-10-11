// ====================================================================================
// === INITIAL SETUP & DATA LOADING ===
// ====================================================================================

// Load a Feature Collection of Brazilian states to define the study area.
var br = ee.FeatureCollection('users/vieiramesquita/BR_UF_2019');

// Load the multi-band precipitation metrics image that was created and exported in the previous script.
// This image contains 24+ bands representing long-term monthly mean and standard deviation of precipitation.
var precip_metrics = ee.Image('projects/ee-vieiramesquita/assets/EdafoZones/precipitation_metrics_edafoZones_br_v3');

// Assign the loaded image to a new variable for easier use.
var image = precip_metrics;

// ====================================================================================
// === HELPER FUNCTIONS ===
// ====================================================================================

// Function that returns new band names like "pc1", "pc2", etc.
var getNewBandNames = function(prefix) {
  // Creates a sequence of numbers from 1 to the total number of bands.
  var seq = ee.List.sequence(1, bandNames.length());
  // Maps over the sequence to create strings with the given prefix, e.g., "pc1", "pc2"...
  return seq.map(function(b) {
    return ee.String(prefix).cat(ee.Number(b).int());
  });
};


// ====================================================================================
// === PRE-PROCESSING FOR PCA ===
// ====================================================================================

// Define the analysis region as the bounding box of Brazil.
var region = br.geometry().bounds();

// Get the native spatial resolution (scale) of the input image.
var scale = precip_metrics.projection().nominalScale();
// Get a list of all band names from the input image.
var bandNames = image.bandNames();

// Calculate the mean of the bands to facilitate the covariance reducer and the standard deviation stretch of the PCA.
// This calculates the mean value for each band across the entire region.
var meanDict = image.reduceRegion({
    reducer: ee.Reducer.mean(),
    geometry: region,
    scale: scale,
    maxPixels: 1e13
});

// Create a constant image from the mean values. Each band in this image is a constant value of that band's mean.
var means = ee.Image.constant(meanDict.values(bandNames));

// Shift the image values to be centered around the mean (i.e., new mean = 0).
// This is a required pre-processing step for PCA.
var centered = image.subtract(means);

// Print the centered image to the console for inspection.
print('Mean-Centered Image:', centered);


// ====================================================================================
// === PRINCIPAL COMPONENT ANALYSIS (PCA) FUNCTION ===
// ====================================================================================

// This function takes a mean-centered image, a working scale, and an analysis region.
// It returns bands with the Principal Component Analysis.
var getPrincipalComponents = function(centered, scale, region) {
  // Convert the mean-centered ee.Image to an Array type for matrix operations.
  var arrays = centered.toArray();

  // Calculate the band-to-band covariance for the selected region.
  // The covariance matrix describes how the different bands vary together.
  var covar = arrays.reduceRegion({
    reducer: ee.Reducer.centeredCovariance(),
    geometry: region,
    scale: scale,
    maxPixels: 1e13
  });

  // Get the covariance result and convert it to an Array object.
  var covarArray = ee.Array(covar.get('array'));

  // Execute the eigen analysis to find eigenvalues and eigenvectors of the covariance matrix.
  // reference: https://ejml.org/
  var eigens = covarArray.eigen();

  // Extract the vector of eigenvalues. These represent the magnitude of variance for each component.
  var eigenValues = eigens.slice(1, 0, 1);
  
  // Extract the matrix of eigenvectors. These define the direction of the new principal component axes.
  var eigenVectors = eigens.slice(1, 1);

  // Calculate the percentage of total variance explained by each principal component.
  var eigenValuesList = eigenValues.toList().flatten();
  var total = eigenValuesList.reduce(ee.Reducer.sum());
  var percentageVariance = eigenValuesList.map(function(item) {
    return (ee.Number(item).divide(total)).multiply(100).format('%.4f');
  });
  
  print('Percentage Variance of Each Component:', percentageVariance);
  
  // Use iterate() to calculate the cumulative sum.
  var cumulativeList = ee.List(percentageVariance.iterate(function(currentValue, previousList) {
    // Cast the inputs to the correct EE object types.
    previousList = ee.List(previousList);
    currentValue = ee.Number.parse(currentValue);
    
    // Safely get the last sum from the list.
    var lastSum = ee.Number(ee.Algorithms.If(
      previousList.size().eq(0), // Condition: Is the list empty?
      0,                         // If true, the last sum was 0.
      previousList.get(-1)       // If false, get the last element.
    ));
    
    // Add the current number to the last sum.
    var newSum = lastSum.add(currentValue);
    
    // Add the new sum to the list and return it for the next iteration.
    return previousList.add(newSum);
  }, ee.List([]))); // Start the process with an empty list.
  
  // Print the final result to the console.
  print('Cumulative List:', cumulativeList);
  
  // Convert the input image bands to a 2D array.
  var arrayImage = arrays.toArray(1);

  // Multiply the image by the eigenvectors to project the data into the new PCA space.
  // This creates the principal component bands.
  var principalComponents = ee.Image(eigenVectors).matrixMultiply(arrayImage);

  // Calculate the square root of the eigenvalues. This is the standard deviation of each principal component.
  var sdImage = ee.Image(eigenValues.sqrt())
    .arrayProject([0]).arrayFlatten([getNewBandNames('sd')]);

  // Return: Normalizes all bands by their standard deviation.
  return principalComponents
    // Project the 2D array down to a 1D array.
    .arrayProject([0])
    // Convert the 1D array image back to a standard multi-band image, with names "pc1", "pc2", etc.
    .arrayFlatten([getNewBandNames('pc')])
    // Normalize the components by dividing by their standard deviation.
    // This results in components with a standard deviation of 1.
    .divide(sdImage);
};

// ====================================================================================
// === EXECUTION, DISPLAY & EXPORT ===
// ====================================================================================

// Run the main PCA function on the centered data.
var pcImage = getPrincipalComponents(centered, scale, region);

// Add different combinations of the first few principal components to the map.
// This helps visualize the main spatial patterns of precipitation variability.
// PC1 typically captures the most variance, PC2 the second most, and so on.
Map.addLayer(pcImage, {bands:['pc3','pc2','pc1'], min: -2, max: 2}, 'PCA_3-2-1_COMP');
Map.addLayer(pcImage, {bands:['pc1','pc3','pc5'], min: -2, max: 2}, 'PCA_1-3-5_COMP');
Map.addLayer(pcImage, {bands:['pc2','pc3','pc5'], min: -2, max: 2}, 'PCA_2-3-5_COMP');

// Set up a task to export the final PCA image to your Google Earth Engine Assets.
Export.image.toAsset({
  image: pcImage,
  description: 'PCA_edafoZones_precip_27bands_br_v2',
  assetId: 'projects/ee-vieiramesquita/assets/EdafoZones/PCA_edafoZones_precip_27bands_br_v2',
  region: region,
  scale: scale,
  maxPixels: 1e13
});