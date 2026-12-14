# Practical Session 2: Effect size and power
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical2.R) and practical2_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages (only run once - leave commented out once installed)
# install.packages("dplyr")
# install.packages("effsize")
# install.packages("WebPower")

# Load packages
library(dplyr)
library(effsize)
library(WebPower)

# Import dataset
practical2_data <- read.csv("practical2_data.csv")

# Filter out participants aged 18 or under
data_over18 <- practical2_data %>% filter(age > 18)

# Check how many participants remain
data_over18 %>% count()

# Calculate mean age by treatment group (example from practical)
data_over18 %>% group_by(treatment_group) %>% summarise(mean_age = mean(age))

# Calculate standard deviation of age by treatment group
age_sd <- data_over18 %>% group_by(treatment_group) %>% summarise(sd_age = sd(age))
age_sd

# Calculate Cohen's d effect size between groups
effect_size <- cohen.d(outcome ~ treatment_group, data = data_over18, within = F)
effect_size

# Power analysis: sample size needed per group for 80% power at alpha = 0.05
# Note: effect_size$estimate pulls the numeric d value from the cohen.d output
# You can put the actual value from the effect size that you got in the previous line of code into this function instead.
power.t.test(d = effect_size$estimate, sig.level = 0.05, power = 0.8, type = "two.sample")
