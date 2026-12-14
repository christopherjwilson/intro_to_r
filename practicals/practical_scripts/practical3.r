# Practical Session 3: Linear Regression in R
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical3.R) and practical3_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Import dataset and check it loaded properly
practical3_data <- read.csv("practical3_data.csv")
practical3_data

# --- Model 1: Simple linear regression (continuous predictor) ---

# Plot avoidance predicted by depression
# Interpretation: There is a clear positive linear relationship - higher
# depression scores are associated with higher avoidance scores.
plot(avoidance ~ depression, data = practical3_data)

# Fit the linear regression model
model <- lm(avoidance ~ depression, data = practical3_data)

# Check regression assumptions (press Enter in the console to cycle through plots)
# 1. Residuals vs Fitted: random scatter around a flat line (linearity holds)
# 2. Normal Q-Q: points follow the diagonal line closely (residuals are normal)
# 3. Scale-Location: roughly horizontal line with even spread (homoscedasticity holds)
# 4. Residuals vs Leverage / Cook's distance: no points outside Cook's distance = 1
plot(model)

# View model results
summary(model)

# Interpretation of Model 1 output:
# - Overall model fit: F(1, 118) = 318.4, p < .001 (significant model)
# - Variance explained: Multiple R-squared = 0.730 (depression explains 73.0%
#   of the variance in avoidance)
# - Intercept: b = -1.21, p = .053 (predicted avoidance when depression is 0)
# - Depression slope: b = 0.74, t = 17.84, p < .001. Depression is a significant
#   positive predictor: each 1-unit increase in depression predicts a 0.74-unit
#   increase in avoidance.

# --- Model 2: Regression with a categorical predictor ---

# Fit model predicting depression from treatment group
model2 <- lm(depression ~ treatment, data = practical3_data)

# Check assumptions for the categorical model
# Note: points line up vertically at each treatment level; spread across groups
# is reasonably even and Q-Q residuals follow the line with no influential outliers
plot(model2)

# View model results
summary(model2)

# Interpretation of Model 2 output:
# - Reference category: R orders levels alphabetically, so ACT is the reference group
# - Intercept: b = 15.33, p < .001 (mean depression score for the ACT group)
# - treatmentCBT: b = -1.08, t = -2.20, p = .030 (CBT mean is 1.08 points lower
#   than ACT, at 14.25)
# - treatmentControl: b = -0.40, t = -0.82, p = .415 (Control mean is 0.40 points
#   lower than ACT, at 14.93 - not a significant difference from ACT)
# - Overall model fit: F(2, 117) = 2.47, p = .089, Multiple R-squared = 0.041
#   (treatment group explains only 4.1% of the variance in depression and the
#   overall model is not statistically significant)
