# Practical Session 7: Factor Analysis
# PSY4179 Research Methods 1

# Before running this script:
# Save this file (Practical7.R) in your Practical7 folder and set your working
# directory in RStudio: Session -> Set Working Directory -> To Source File Location
# (Note: no CSV file is needed today as we are using the built-in bfi dataset)

# Install packages if not already installed (uncomment to run once)
# install.packages("tidyverse")
# install.packages("psych")
# install.packages("GPArotation")

# Load packages
library(tidyverse)   # for data manipulation and the %>% pipe
library(psych)       # for bfi dataset, describe(), KMO(), cortest.bartlett(), fa()
library(GPArotation) # required by psych for oblimin factor rotation

# ==============================================================================
# Task 1 & 2: Load and filter the data
# ==============================================================================

# Load the built-in bfi dataset from the psych package
data("bfi")

# Keep only the 25 personality items (columns 1 to 25) and remove missing cases
bfidata <- bfi[1:25] %>% na.omit()

# ==============================================================================
# Task 3: Examine the data
# ==============================================================================

# View descriptive statistics for all 25 items (all scored on a 1-6 scale)
describe(bfidata)

# Check the number of complete responses remaining after na.omit()
bfidata %>% complete.cases() %>% sum()

# Output note:
# - Out of the original 2,800 participants, 2,436 complete responses remain.

# ==============================================================================
# Task 4: Check assumptions for factor analysis
# ==============================================================================

# Create a correlation matrix of the 25 items
bfi.matrix <- cor(bfidata)

# Run Bartlett's test of sphericity (n = 2436 complete cases)
cortest.bartlett(bfi.matrix, n = 2436)

# Interpretation of Bartlett's test:
# - The chi-square test is highly significant (p < .001), confirming that the
#   correlation matrix is significantly different from an identity matrix
#   (i.e., the items are sufficiently correlated for factor analysis).

# Run the Kaiser-Meyer-Olkin (KMO) measure of sampling adequacy
KMO(bfidata)
# KMO(bfi.matrix) # gives the exact same result using the correlation matrix

# Interpretation of KMO:
# - Overall MSA is around 0.85 (well above the 0.60 minimum and in the
#   "meritorious" 0.80+ range), and all individual item MSAs are well above 0.70,
#   indicating the data are well suited for factor analysis.

# ==============================================================================
# Task 5: Run parallel analysis and factor analysis
# ==============================================================================

# Run parallel analysis to help determine how many factors to extract
fa.parallel(bfidata)

# Interpretation of parallel analysis:
# - Parallel analysis suggests 6 factors, though the scree plot shows a clear
#   elbow after 5 factors (with the 6th factor eigenvalue sitting very close
#   to the simulated random-data threshold).

# Run initial unrotated principal axis factor analysis with 6 factors
factoranalysis1 <- fa(bfidata, nfactors = 6, fm = "pa", max.iter = 100, rotate = "none")
factoranalysis1

# Interpretation of the 6-factor unrotated solution:
# - Looking at the eigenvalues (SS loadings) and proportion of variance
#   explained, the first 5 factors each account for a meaningful share of
#   variance, whereas the 6th factor has a low eigenvalue and explains very
#   little additional variance (and lacks clear theoretical meaning).
# - Retaining 5 factors is therefore optimal and aligns with the theoretical
#   Big Five personality structure.


# NOTE: This is an interpretation. If we did not already know that there were 5 factors in the Big 5 questionnaire, we might examine a solution with 4 factors etc.


# Re-run factor analysis with 5 factors and oblique ("oblimin") rotation
# (oblimin is appropriate because personality traits are expected to correlate)
factoranalysis2 <- fa(bfidata, nfactors = 5, fm = "pa", max.iter = 100, rotate = "oblimin")
factoranalysis2

# Visualise the factor structure and item loadings
fa.diagram(factoranalysis2)

# Interpretation of the 5-factor oblimin solution:
# - Each group of 5 items loads cleanly onto its expected personality factor:
#   * PA1 / Neuroticism (N1-N5)
#   * PA2 / Extraversion (E1-E5)
#   * PA3 / Conscientiousness (C1-C5)
#   * PA4 / Agreeableness (A1-A5)
#   * PA5 / Openness (O1-O5)
# - Note that negatively worded items (such as A1, C4, C5, E1, E2, O2, O5) show
#   negative loadings on their respective factors, as expected before reverse-coding.
# - The factor correlation matrix (Phi) shows modest correlations between factors
#   (e.g., Extraversion and Agreeableness, or Neuroticism negatively with
#   Extraversion and Conscientiousness), supporting the choice of oblimin rotation.