# Practical Session 6: Mediation Analysis
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical6.R) and practical6_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages if not already installed (uncomment to run once)
# install.packages("mediation")
# install.packages("multilevel")
# install.packages("bda")
# install.packages("gvlma")
# install.packages("stargazer")

# Load packages
library(mediation)  # for Preacher and Hayes bootstrapped mediation
library(multilevel) # for Sobel test option
library(bda)        # for Sobel test (mediation.test)
library(gvlma)      # for checking linear model assumptions
library(stargazer)  # for regression comparison tables

# Import dataset and check it loaded properly
practical6_data <- read.csv("practical6_data.csv")
practical6_data

# ==============================================================================
# 1. Baron and Kenny (1986) Approach
# ==============================================================================
# X (predictor) = cond (0 = low importance, 1 = high importance)
# M (mediator)  = pmi (presumed media influence)
# Y (outcome)   = reaction (behavioural reaction to sugar shortage story)

# Step 1: Total effect of X on Y (Path c)
fit <- lm(reaction ~ cond, data = practical6_data)

# Step 2: Effect of X on M (Path a)
fita <- lm(pmi ~ cond, data = practical6_data)

# Step 3: Effect of M on Y (Path b)
fitb <- lm(reaction ~ pmi, data = practical6_data)

# Step 4: Direct effect / Path c' ( X on Y, controlling for M). This is often phrased as Y on X and suggested in the literature that is should be entered this way. However, I have recently come to understand that this was incorrect, and that the outcome variable (Y) should remain in its normal position.
fitc <- lm(reaction ~ cond + pmi, data = practical6_data)

# View all four regression models side by side
stargazer(fit, fita, fitb, fitc, type = "text", title = "Baron and Kenny Method")

# Sobel test for the indirect effect (arguments: mediator, predictor, outcome)
mediation.test(practical6_data$pmi, practical6_data$cond, practical6_data$reaction)

# Interpretation of Baron and Kenny (1986) output:
# - Path c (Total effect, reaction ~ cond): b = 0.50, SE = 0.28, t = 1.79, p = .077.
#   Under strict Baron & Kenny rules, this fails the first hurdle because the
#   total effect is not statistically significant at p < .05.
# - Path a (pmi ~ cond): b = 0.48, SE = 0.24, t = 2.02, p = .045 (significant:
#   high media importance increases presumed media influence).
# - Path b (reaction ~ pmi controlling for cond): b = 0.51, SE = 0.10, t = 5.22,
#   p < .001 (significant: higher presumed media influence predicts stronger reaction).
# - Path c' (Direct effect, reaction ~ cond + pmi): b = 0.25, SE = 0.26, t = 0.99,
#   p = .322 (non-significant when controlling for pmi).
# - Sobel test: indirect effect ab = 0.24, SE = 0.13, z = 1.89, p = .059 (marginal,
#   just above .05).
# - Conclusion (Baron & Kenny): Strictly speaking, mediation is not supported
#   under the classic Baron & Kenny criteria because Path c (total effect) and
#   the Sobel test are both non-significant (p > .05).

# ==============================================================================
# 2. Preacher and Hayes (2008) Approach (Bootstrapping)
# ==============================================================================

# Step 1: Fit the mediator model (Path a) and outcome model (Paths c' and b)
fitM <- lm(pmi ~ cond, data = practical6_data)
fitY <- lm(reaction ~ cond + pmi, data = practical6_data)

# Step 2: Check regression assumptions for both models
gvlma(fitM)
gvlma(fitY)

# Note on assumptions:
# - Both fitM and fitY satisfy the global linear model checks (all p > .05).

# Step 3: Run bootstrapped mediation analysis (5,000 resamples)
set.seed(1234) # optional: ensures identical bootstrap CIs each run
fitMed <- mediate(fitM, fitY, treat = "cond", mediator = "pmi", boot = TRUE, sims = 5000)

# View and plot mediation results
summary(fitMed)
plot(fitMed)

# Interpretation of Preacher and Hayes (2008) output:
# - ACME (Average Causal Mediation Effect / indirect effect, a * b):
#   Estimate = 0.24, 95% CI [0.01, 0.51], p = .039. Because the 95% bootstrapped
#   confidence interval does not include zero (p < .05), the indirect effect is
#   statistically significant.
# - ADE (Average Direct Effect / Path c'):
#   Estimate = 0.25, 95% CI [-0.26, 0.76], p = .330 (not significant; the direct
#   effect of condition on reaction disappears once pmi is accounted for).
# - Total Effect (Path c):
#   Estimate = 0.50, 95% CI [-0.05, 1.03], p = .078 (not significant on its own).
# - Prop. Mediated: ~0.49 (roughly 48.8% of the total effect operates through pmi).
# - Conclusion (Preacher & Hayes): There IS a significant mediation effect.
#   Modern mediation analysis does not require a significant total effect (Path c)
#   first, and non-parametric bootstrapping provides higher power than the Sobel
#   test. Experimental condition indirectly increases behavioural reactions to
#   the sugar shortage story by increasing presumed media influence (pmi).