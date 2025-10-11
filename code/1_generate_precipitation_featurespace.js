// ====================================================================================
// === FUNCTION DEFINITIONS ===
// ====================================================================================


/**
 * Converts monthly average precipitation rate (mm/hr) to total monthly precipitation (mm/month).
 * @param {ee.Image} img - A monthly precipitation image (from GPM IMERG).
 * @return {ee.Image} An image with a single band representing total precipitation in mm/month.
 */
function cal_preciptation(img){

  // Extracts the year and month from the image's timestamp metadata.
  var img_year = ee.Date(img.get('system:time_start')).get('year');
  var img_month = ee.Date(img.get('system:time_start')).get('month');
  
  // Creates a dictionary to get the number of hours in each month.
  // This is the conversion coefficient from mm/hr to mm/month.
  var coeff_cal = ee.Dictionary({
    1: 744, // Jan: 31 days * 24 hours
    // For February, it checks if it's a leap year to use 29 or 28 days.
    2: ee.Algorithms.If(
         (img_year.mod(4).eq(0).and(img_year.mod(100).neq(0))) // Leap year rule
         .or(img_year.mod(400).eq(0)),                        // Leap year exception rule
         696, // Hours in a leap February (29 * 24)
         672  // Hours in a common February (28 * 24)
       ),
    3: 744, // Mar
    4: 720, // Apr
    5: 744, // May
    6: 720, // Jun
    7: 744, // Jul
    8: 744, // Aug
    9: 720, // Sep
    10: 744, // Oct
    11: 720, // Nov
    12: 744, // Dec
  });
  
  // Selects the precipitation band and multiplies by the hours in the month
  // to get the total monthly precipitation.
  return img.select('precipitation').multiply(ee.Number(coeff_cal.get(ee.Number(img_month))));
}

// ====================================================================================
// === VISUALIZATION PARAMETERS ===
// ====================================================================================

// Defines a color palette and range for visualizing precipitation.
var precipitationVis = {
  min: 0, 
  max: 150, 
  palette:[
    '000096','0064ff', '00b4ff', '33db80', '9beb4a',
    'ffeb00', 'ffb300', 'ff6400', 'eb1e00', 'af0000'
]};


// ====================================================================================
// === DATA PROCESSING ===
// ====================================================================================

// Loads the GPM IMERG V7 monthly precipitation image collection.
// The data is in precipitation rate (mm/hr).
var gpm_preciptation = ee.ImageCollection('NASA/GPM_L3/IMERG_MONTHLY_V07');

// Creates a list of numbers from 1 to 12 to represent each month.
var months = ee.List.sequence(1, 12, 1);

// This maps over each month to calculate long-term statistics.
var precip_metrics = months.map(function(month){
  
  // Filters the GPM collection to get all images for a specific month across all years.
  var precipitation_data = gpm_preciptation
    .filter(ee.Filter.calendarRange(month, month, 'month'))
    .map(cal_preciptation); // Applies the function to convert units to mm/month.
    
  // Calculates the long-term mean for the month.
  var precp_mean = precipitation_data.mean()
    .rename(ee.String('precipitaion_mean_m').cat(ee.Number(month).toInt().format()));
    
  // Calculates the long-term standard deviation for the month.
  var precp_stdDev = precipitation_data.reduce(ee.Reducer.stdDev())
    .rename(ee.String('precipitaion_stdDev_m').cat(ee.Number(month).toInt().format()));
    
  // Returns a single image with two bands: the mean and std dev for that month.
  return ee.Image([]).addBands([precp_mean, precp_stdDev]);
});

// Converts the ImageCollection of monthly stats into a single multi-band image.
// Each band will represent a statistic for a specific month.
precip_metrics = ee.ImageCollection(precip_metrics).toBands();

// Cleans up the band names. The .toBands() function adds a "0_", "1_", etc. prefix.
// This code removes that prefix, leaving names like "precipitaion_mean_m1".
precip_metrics = ee.Image(precip_metrics).rename(precip_metrics.bandNames().map(function(band){
  return ee.String(band).split('_').slice(1).join('_');
}));

// Calculates the standard deviation across the 12 monthly *means*.
// This gives a measure of precipitation seasonality (how much it varies throughout the year).
var precip_metrics_stdDev = precip_metrics.select('precipitaion_mean_m.*')
  .reduce(ee.Reducer.stdDev()).rename('precipitaion_m_stdDev');

// Calculates the 1st and 99th percentile across the 12 monthly *means*.
// This shows the range of typical monthly precipitation values.
var precip_metrics_perc = precip_metrics.select('precipitaion_mean_m.*')
  .reduce(ee.Reducer.percentile([1,99])).rename(['precipitaion_m_p1','precipitaion_m_p99']);

// Adds these new summary bands (seasonality and percentile range) to the main image.
precip_metrics = precip_metrics.addBands([precip_metrics_stdDev, precip_metrics_perc]);


// ====================================================================================
// === GEOMETRY, EXPORT, AND DISPLAY ===
// ====================================================================================

// Loads a Feature Collection of Brazilian states from a user's assets.
var br = ee.FeatureCollection('users/vieiramesquita/BR_UF_2019');

// This filters for Goiás and the Federal District, but the result `goias` is not used later.
var goias = br
  .filter(ee.Filter.inList('SIGLA_UF',['GO','DF']));

// Creates a single bounding box geometry that covers all of Brazil.
br = br.geometry().bounds();

// Clips the global precipitation data to the bounding box of Brazil.
precip_metrics = precip_metrics.clip(br);

// Gets the native spatial resolution (pixel size) of the GPM data.
var gpm_res = gpm_preciptation.first().projection().nominalScale();

// Sets up a task to export the final multi-band image to your GEE Assets.
Export.image.toAsset({
  image: precip_metrics.toFloat(), // The final image to save.
  description: 'precipitation_metrics_edafoZones_br_v3', // Name of the task in the Tasks tab.
  assetId: 'projects/ee-vieiramesquita/assets/EdafoZones/precipitation_metrics_edafoZones_br_v3', // Path to save in Assets.
  region: br, // The region to export (all of Brazil).
  scale: gpm_res.getInfo(), // The pixel size for the export (using native resolution).
  crs: 'EPSG:4326', // The coordinate system (standard lat/lon).
  maxPixels: 1e13, // Allows exporting a very large number of pixels.
});

// Prints all the final band names to the console for you to see.
print(precip_metrics.bandNames());

// Adds one of the result layers to the map for visualization.
// .select(11) selects the 12th band in the image.
Map.addLayer(precip_metrics.select(11), precipitationVis);
