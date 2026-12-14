# Practical Session 5: Moderation Analysis
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical5.R) and practical5_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages if not already installed (uncomment to run once)
# install.packages("gvlma")
# install.packages("mctest")
# install.packages("rockchalk")

# Load packages
library(gvlma)     # for global linear model assumption checks
library(mctest)    # for multicollinearity checks
library(rockchalk) # for plotting and testing moderation slopes

# Import dataset and check it loaded properly
practical5_data <- read.csv("practical5_data.csv")
practical5_data

# Fit the moderation model (anxiety * attention includes both main effects and interaction)
model1 <- lm(depression ~ anxiety * attention, data = practical5_data)

#  Check model assumptions
gvlma(model1)
mctest(model1)

# Note on assumption checks:
# - gvlma: all global linear model assumptions (skewness, kurtosis, link function,
#   heteroscedasticity) are acceptable (all p > .05).
# - mctest: VIF values are high (anxiety = 53.6, attention = 103.6,
#   interaction = 167.1). This is expected because the interaction term is
#   created by multiplying the two uncentered predictors together (ignored for the purposes of this exercise but should be noted in real analysis).

# View and interpret the regression model results
summary(model1)

# Interpretation of Model 1 output:
# - Overall model fit: F(3, 96) = 1100, p < .001, Multiple R-squared = 0.972
#   (the model explains 97.2% of the variance in depression).
# - Interaction term (anxiety:attention): b = 0.00072, t = 2.97, p = .004.
#   The interaction is statistically significant, indicating that attention
#   moderates the relationship between anxiety and depression.
# - Note on main effects: anxiety (b = 0.31, p = .405) and attention
#   (b = 0.0086, p = .077) are non-significant here, which in an uncentered
#   moderation model simply reflects their effects when the other variable is 0.

# 4. Plot the interaction (simple slopes at -1 SD, Mean, and +1 SD of attention)
ps <- plotSlopes(model1,
                 plotx = "anxiety",
                 modx = "attention",
                 modxVals = "std.dev",
                 xlab = "Anxiety",
                 ylab = "Depression",
                 main = "Moderation of Anxiety on Depression by Attention")
ps

#  Test the significance of the simple slopes across levels of attention
ts <- testSlopes(ps)
plot(ts)

#  Interpretation of the simple slopes test:
# - At low attention (-1 SD = 1275.93 ms): anxiety positively predicts
#   depression (b = 1.23, t = 16.75, p < .001).
# - At mean attention (1486.45 ms): the positive effect of anxiety on
#   depression strengthens (b = 1.38, t = 27.43, p < .001).
# - At high attention (+1 SD = 1696.96 ms): the positive effect of anxiety on
#   depression is strongest (b = 1.53, t = 21.83, p < .001).
# - Across all levels of attention, higher anxiety predicts higher depression,
#   and the slope becomes steeper as attention time increases.

# 7. Overall conclusion:
# - A multiple regression moderation analysis showed that the model significantly
#   predicted depression scores, F(3, 96) = 1100, p < .001, R-squared = .972.
#   There was a significant interaction between anxiety and attention
#   (b = 0.00072, t = 2.97, p = .004), confirming that attention moderates the
#   relationship between anxiety and depression. Simple slopes analysis at -1 SD,
#   mean, and +1 SD of attention showed that anxiety significantly and positively
#   predicted depression at all three levels (b = 1.23, 1.38, and 1.53, all
#   p < .001), with the positive association between anxiety and depression
#   becoming stronger at higher attention values.
