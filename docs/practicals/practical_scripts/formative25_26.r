# Formative Exercise 2025 - 2026 (example)
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file and data_formative26.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages if not already installed (uncomment to run once)
# install.packages(c("dplyr", "psych", "rockchalk", "interactions", "gvlma", "mctest"))

# Load packages
library(dplyr)        # for data manipulation and the %>% pipe
library(psych)        # for describeBy()
library(rockchalk)    # for plotSlopes() and testSlopes()
library(interactions) # for interact_plot()
library(gvlma)        # for global linear model assumption checks
library(mctest)       # for multicollinearity checks

# Import dataset and check it loaded properly
formative_data <- read.csv("data_formative26.csv")
str(formative_data)

# ==============================================================================
# 1. Descriptive Statistics (Outcome by Treatment Condition, N = 500)
# ==============================================================================

# Option A: Using dplyr
summary_stats <- formative_data %>%
  group_by(treatment_condition) %>%
  summarize(
    mean_outcome = mean(outcome),
    sd_outcome   = sd(outcome)
  )
summary_stats

# Option B: Using psych
describeBy(formative_data$outcome, group = formative_data$treatment_condition)

# Results (full sample, N = 500):
# - Control (n = 178): M = -2.07, SD = 5.38
# - CBT     (n = 176): M =  3.45, SD = 5.66
# - ACT     (n = 146): M =  7.81, SD = 7.09

# ==============================================================================
# 2. Sample Characteristics (Sleep Quality vs. Population Mean = 55)
# ==============================================================================

sleep_stats <- formative_data %>%
  summarize(
    mean_sleep = mean(sleep_quality, na.rm = TRUE),
    sd_sleep   = sd(sleep_quality, na.rm = TRUE)
  )
sleep_stats

# One-sample t-test comparing sample sleep quality against population average of 55
t_test_result <- t.test(formative_data$sleep_quality, mu = 55)
t_test_result

# Interpretation:
# - Sample sleep quality is M = 49.56 (SD = 9.17), which is 5.44 points lower
#   than the general population average of 55.
# - The one-sample t-test confirms this difference is statistically significant:
#   t(499) = -13.27, p < .001, 95% CI [48.76, 50.37]. Participants in this
#   sample report significantly poorer sleep quality than the general population.

# ==============================================================================
# 3. Data Filtering (Adults Aged 18-65)
# ==============================================================================

filtered_data <- formative_data %>%
  filter(age >= 18 & age <= 65)

# Recalculate outcome mean and SD by treatment condition (n = 464 remaining)
filtered_summary_stats <- filtered_data %>%
  group_by(treatment_condition) %>%
  summarize(
    mean_outcome = mean(outcome, na.rm = TRUE),
    sd_outcome   = sd(outcome, na.rm = TRUE)
  )
filtered_summary_stats

# Results (filtered sample, n = 464):
# - Control (n = 169): M = -2.21, SD = 5.29
# - CBT     (n = 158): M =  3.44, SD = 5.77
# - ACT     (n = 137): M =  7.78, SD = 7.19

# ==============================================================================
# 4. Hierarchical Multiple Regression (Model Building)
# ==============================================================================

# Set "control" as the reference category so CBT and ACT are compared against it
filtered_data$treatment_condition <- as.factor(filtered_data$treatment_condition)
filtered_data$treatment_condition <- relevel(filtered_data$treatment_condition, ref = "control")

# Model 0: Null model (intercept only)
model0 <- lm(outcome ~ 1, data = filtered_data)

# Model 1: Treatment condition only
model1 <- lm(outcome ~ treatment_condition, data = filtered_data)

# Model 2: Treatment condition + stress level
model2 <- lm(outcome ~ treatment_condition + stress_level, data = filtered_data)

# Model 3: Treatment condition + sleep quality + stress level (main effects)
model3 <- lm(outcome ~ treatment_condition + sleep_quality + stress_level, data = filtered_data)

# Model 4: Full model with treatment_condition * sleep_quality interaction + stress
model4 <- lm(outcome ~ treatment_condition * sleep_quality + stress_level, data = filtered_data)

# Compare incremental model fit
anova(model0, model1, model2, model3, model4)
AIC(model0, model1, model2, model3, model4)

# Inspect model summaries
summary(model2)
summary(model3)
summary(model4)

# Interpretation of model comparisons:
# - Model 1 (treatment): F(2, 461) = 135.78, p < .001, R2 = .312, AIC = 2992.47
# - Model 2 (+ stress): F(1, 460) = 37.09, p < .001, R2 = .355, AIC = 2964.78
# - Model 3 (+ sleep): F(1, 459) = 84.87, p < .001, R2 = .452, AIC = 2890.71
# - Model 4 (+ treatment * sleep interaction): F(2, 457) = 9.70, p < .001,
#   R2 = .475 (Adjusted R2 = .468), AIC = 2875.42.
# - Every step significantly improves fit (all p < .001) and lowers AIC;
#   Model 4 is the best-fitting model, explaining 47.5% of outcome variance.

# ==============================================================================
# 5. Covariate Influence (Stress Level)
# ==============================================================================

# Interpretation of stress_level across models:
# - Initial stress significantly and negatively predicts outcome improvement in
#   Model 2 (b = -0.31, t = -5.51, p < .001), Model 3 (b = -0.28, t = -5.38,
#   p < .001), and Model 4 (b = -0.27, t = -5.32, p < .001).
# - Controlling for treatment and sleep quality, each 1-unit increase in initial
#   stress predicts a 0.27-point reduction in mental health improvement.

# ==============================================================================
# 6 & 7. Treatment Interaction & Moderation Effects (rockchalk & interactions)
# ==============================================================================

# Interpretation of interaction terms in Model 4:
# - treatment_conditionCBT:sleep_quality: b = 0.23, SE = 0.07, t = 3.38, p < .001
# - treatment_conditionACT:sleep_quality: b = 0.28, SE = 0.07, t = 4.15, p < .001
# - Both interaction terms are statistically significant, confirming that the
#   effectiveness of CBT and ACT (relative to Control) depends on sleep quality.

# Plot simple slopes of sleep_quality across each treatment condition (rockchalk)
# Putting sleep_quality on plotx and treatment_condition on modx lets us test
# the simple slope of sleep quality within each treatment group via testSlopes()
ps <- plotSlopes(
  model4,
  plotx    = "sleep_quality",
  modx     = "treatment_condition",
  xlab     = "Sleep Quality",
  ylab     = "Outcome Change",
  main     = "Interaction of Treatment Condition and Sleep Quality on Outcome"
)

# Test the significance of the sleep quality slope within each treatment condition
ts <- testSlopes(ps)
plot(ts)

# Alternative interaction plot using the interactions package
interact_plot(
  model4,
  pred        = sleep_quality,
  modx        = treatment_condition,
  plot.points = TRUE
)

# Interpretation of simple slopes (when sleep_quality significantly predicts outcome):
# - Control group: b = 0.08, SE = 0.05, t = 1.68, p = .094 (not significant;
#   sleep quality does not significantly predict outcome in the Control group).
# - CBT group: b = 0.31, SE = 0.05, t = 6.43, p < .001 (significant positive
#   slope; better sleep quality predicts substantially greater improvement in CBT).
# - ACT group: b = 0.36, SE = 0.05, t = 7.76, p < .001 (significant positive
#   slope; better sleep quality predicts the strongest improvement in ACT).

# ==============================================================================
# 8. Synthesis (Overall Conclusion)
# ==============================================================================
# - Hierarchical regression on adults aged 18-65 (n = 464) shows that treatment
#   condition, baseline stress, sleep quality, and the treatment-by-sleep
#   interaction together explain 47.5% of the variance in outcome improvement
#   (F(6, 457) = 68.82, p < .001). Higher baseline stress consistently predicts
#   smaller improvement (b = -0.27, p < .001). Crucially, sleep quality moderates
#   treatment effectiveness: while sleep quality has no significant effect in
#   the Control group (b = 0.08, p = .094), it strongly and positively predicts
#   improvement in both CBT (b = 0.31, p < .001) and ACT (b = 0.36, p < .001).
#   The researchers should conclude that CBT and ACT outperform Treatment as
#   Usual, particularly for clients entering