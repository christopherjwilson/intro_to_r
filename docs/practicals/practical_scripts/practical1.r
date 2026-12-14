# Practical Session 1: Introduction to R and RStudio
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file (Practical1.R) and practical1_data.csv in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Add two ages together
23 + 45

# Save table ages to a vector and print to console
ages <- c(23, 45, 32)
ages

# Mean and standard deviation of table ages
mean_age <- mean(ages)
mean_age

sd_age <- sd(ages)
sd_age

# Multiply all values in ages by 2
ages_doubled <- ages * 2
ages_doubled

# Import dataset
# If you get a "cannot open file" error, check that your working directory
# is set to the folder where practical1_data.csv is saved
data <- read.csv("practical1_data.csv")
data

# Open dataset in the RStudio viewer
View(data)

# Mean and SD of the age column in the dataset
# Note: this overwrites the earlier mean_age and sd_age objects
mean_age <- mean(data$age)
mean_age

sd_age <- sd(data$age)
sd_age
