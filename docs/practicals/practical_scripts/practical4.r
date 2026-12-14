# Practical Session 4: Multiple Regression
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical4.R) and practical4_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages if not already installed (uncomment to run once)
# install.packages("tidyverse")
# install.packages("mctest")
# install.packages("gvlma")

# Load packages
library(tidyverse) # for data manipulation (includes dplyr and the %>% pipe), and visualisation
library(mctest)    # for multicollinearity
library(gvlma)     # for checking assumptions

# Import dataset and check it loaded properly
# (Note: the practical text (on the website) has a typo saying practical3_data, but practical4_data
# is the correct dataset)
practical4_data <- read.csv("practical4_data.csv")
practical4_data

#  Calculate group means for severity, trust score, and wellbeing after 3 months
practical4_data %>%
  group_by(treatment_group) %>%
  summarise(mean_severity = mean(level_of_severity),
            mean_trust = mean(trust_score),
            mean_wellbeing = mean(wellbeing_after_3_months))

# Interpretation of group means:
# - Control group: severity = 10.13, trust = 51.15, wellbeing = 4.83
# - Therapy group: severity = 9.60, trust = 48.91, wellbeing = 5.04
# - Overall, the means across the two groups are very similar on all three
#   variables (wellbeing differs by only 0.21 points on a 0-10 scale).

#  Run hierarchical multiple regression models (outcome = wellbeing_after_3_months)

# Model 0: Intercept only (null model)
model0 <- lm(wellbeing_after_3_months ~ 1, data = practical4_data)

# Model 1: treatment_group and level_of_severity
model1 <- lm(wellbeing_after_3_months ~ treatment_group + level_of_severity, data = practical4_data)

# Model 2: treatment_group, level_of_severity, and trust_score
model2 <- lm(wellbeing_after_3_months ~ treatment_group + level_of_severity + trust_score, data = practical4_data)

# Check multicollinearity in Model 2
mctest(model2, type = "b")

# Interpretation of multicollinearity check:
# - All VIF values are close to 1 (treatment_group = 1.02, severity = 1.05,
#   trust_score = 1.03), well below the threshold of 5.
# - Multicollinearity is not an issue in this model.

#  Check other regression assumptions for Model 2 (press Enter to cycle through plots)
# - Residuals vs Fitted: random scatter around a flat line (linearity holds)
# - Normal Q-Q: points follow the diagonal line closely (residuals are normal)
# - Scale-Location: roughly horizontal line with even spread (homoscedasticity holds)
# - Residuals vs Leverage: no points outside Cook's distance = 1 (no influential outliers)
plot(model2)

# Compare the models using ANOVA and AIC
anova(model0, model1, model2)
AIC(model0, model1, model2)

# Interpretation of model comparisons:
# - Model 0 vs Model 1: F(2, 97) = 63.28, p < .001. Adding treatment_group and
#   level_of_severity significantly improves model fit over the null model
#   (AIC drops from 462.20 to 382.13).
# - Model 1 vs Model 2: F(1, 96) = 0.02, p = .891. Adding trust_score does not
#   significantly improve the model (AIC worsens slightly from 382.13 to 384.11).
# - Model 1 is therefore the preferred, more parsimonious model.

# View full results for Model 1 (and Model 2 to confirm trust_score effect)
summary(model1)
summary(model2)

# Overall conclusions for the research questions:
# - Model 1 explains 56.9% of the variance in wellbeing after 3 months
#   (R-squared = 0.569, Adjusted R-squared = 0.560, F(2, 97) = 63.92, p < .001).
# - Symptom severity at entry is a strong, significant negative predictor of
#   wellbeing (b = -0.85, t = -11.29, p < .001): each 1-unit increase in initial
#   severity predicts a 0.85-point decrease in wellbeing at 3 months.
# - Treatment group does not significantly predict wellbeing when controlling
#   for severity (therapy vs control: b = -0.24, t = -0.73, p = .467).
# - Client trust in the psychologist does not predict wellbeing once treatment
#   group and severity are accounted for (Model 2: b = 0.001, t = 0.14, p = .891).
