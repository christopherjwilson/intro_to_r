# Practical 8: Clinically Significant and Reliable Change
# PSY4179 Research Methods 1

# Before running this script:
# 1. Save this file and the three datasets (GAD.xlsx, SFSCS.xlsx, pmp_data.csv)
#    in the same folder
# 2. Set your working directory in RStudio:
#    Session -> Set Working Directory -> To Source File Location

# Install packages if not already installed (uncomment to run once)
# install.packages(c("tidyverse", "readxl", "clinicalsignificance", "rciplot"))
z
# Load packages
library(tidyverse)            # includes dplyr (and the %>% pipe), tidyr, readr, ggplot2
library(readxl)               # for importing .xlsx Excel files
library(clinicalsignificance) # for Jacobson-Truax RCI and CSC analysis
library(rciplot)              # for plotting RCI directly from wide data

# ==============================================================================
# Part 1: Introductory Concepts
# ==============================================================================

# --- Task 1: Import and reshape the GAD-7 dataset ---

# Import GAD.xlsx and add a participant ID column
# Note: the columns in GAD.xlsx are named GAD_pre and GAD_post
gad_wide <- read_excel("GAD.xlsx") %>%
  mutate(id = row_number())

# Check structure of the wide data (N = 29)
str(gad_wide)

# Reshape from wide to long format (one row per participant per timepoint)
gad_long <- gad_wide %>%
  pivot_longer(
    cols      = c(GAD_pre, GAD_post),
    names_to  = "time",
    values_to = "gad7"
  )

# --- Task 2: Run the combined CSC and RCI analysis (GAD-7) ---

# Lower scores indicate lower anxiety (better_is = "lower")
# Normative parameters: M_func = 4.8, SD_func = 3.2, reliability = 0.85
gad_cs <- cs_combined(
  data          = gad_long,
  id            = id,
  time          = time,
  outcome       = gad7,
  pre           = "GAD_pre",
  post          = "GAD_post",
  reliability   = 0.85,
  m_functional  = 4.8,
  sd_functional = 3.2,
  cutoff_type   = "c",
  better_is     = "lower"
)

summary(gad_cs)
plot(gad_cs)

# Alternative rapid plot directly from wide data using rciplot
rciplot(
  data        = gad_wide,
  pre         = "GAD_pre",
  post        = "GAD_post",
  reliability = 0.85
)

# Interpretation of GAD-7 results (Criterion C):
# - Sample descriptives: Pre M = 17.14 (SD = 2.39), Post M = 10.93 (SD = 3.73).
# - Criterion C cutoff = 11.87 (weighted midpoint; scores below 11.87 are closer
#   to the non-clinical distribution than the clinical distribution).
# - Classification (N = 29):
#   * Recovered (reliable change |RCI| > 1.96 + post < 11.87): 14 clients (48.3%)
#   * Improved (reliable change |RCI| > 1.96, but post >= 11.87): 8 clients (27.6%)
#   * Unchanged (within measurement error, |RCI| <= 1.96): 7 clients (24.1%)
#   * Deteriorated: 0 clients (0.0%)
# - Plot comparison: cs_combined() plot shows both the RCI diagonal corridor
#   and the clinical cutoff lines, placing "Recovered" clients in the bottom-right
#   quadrant. rciplot() displays only the RCI diagonal band (reliable change
#   vs. unchanged/deteriorated) without a normative cutoff.

# --- Task 3: Independent practice with SFSCS.xlsx ---

# Import SFSCS.xlsx and inspect pre/post means to check scoring direction
sfscs_wide <- read_excel("SFSCS.xlsx") %>%
  mutate(id = row_number())

summary(sfscs_wide)
# Note: Pre-treatment mean is 2.26 (SD = 0.72), which is lower than the
# non-clinical mean of 2.79 (and post mean rises to 2.85), confirming that
# higher scores represent better social functioning (better_is = "higher").

# Reshape to long format
sfscs_long <- sfscs_wide %>%
  pivot_longer(
    cols      = c(SFSCS_pre, SFSCS_post),
    names_to  = "time",
    values_to = "sfscs"
  )

# Run combined CSC and RCI analysis using Criterion C
sfscs_cs <- cs_combined(
  data          = sfscs_long,
  id            = id,
  time          = time,
  outcome       = sfscs,
  pre           = "SFSCS_pre",
  post          = "SFSCS_post",
  reliability   = 0.83,
  m_functional  = 2.79,
  sd_functional = 0.68,
  cutoff_type   = "c",
  better_is     = "higher"
)

summary(sfscs_cs)
plot(sfscs_cs)

# Interpretation of SFSCS results (N = 13):
# - Criterion C cutoff = 2.53 (scores above 2.53 fall on the functional side).
# - Classification:
#   * Recovered:    6 of 13 clients (46.2%)
#   * Improved:     1 of 13 clients (7.7%)
#   * Unchanged:    6 of 13 clients (46.2%)
#   * Deteriorated: 0 clients (0.0%)
# - Just over half of the sample (53.8%) showed reliable improvement, and 6 of
#   those 7 clients also crossed the cutoff into the functional range.

# ==============================================================================
# Part 2: Advanced Concepts
# ==============================================================================

# --- Task 4: Comparing Criteria A, B, and C on GAD-7 ---

# Criterion A (> 2 SD from clinical mean: "no longer clearly clinical")
gad_cs_a <- cs_combined(
  data          = gad_long,
  id            = id,
  time          = time,
  outcome       = gad7,
  pre           = "GAD_pre",
  post          = "GAD_post",
  reliability   = 0.85,
  m_functional  = 4.8,
  sd_functional = 3.2,
  cutoff_type   = "a",
  better_is     = "lower"
)

# Criterion B (within 2 SD of non-clinical mean: "looks like the general population")
gad_cs_b <- cs_combined(
  data          = gad_long,
  id            = id,
  time          = time,
  outcome       = gad7,
  pre           = "GAD_pre",
  post          = "GAD_post",
  reliability   = 0.85,
  m_functional  = 4.8,
  sd_functional = 3.2,
  cutoff_type   = "b",
  better_is     = "lower"
)

summary(gad_cs_a)
summary(gad_cs_b)

# Comparison of Criteria A, B, and C:
# - Criterion A cutoff = 12.37 (17.14 - 2 * 2.39) -> 19 Recovered (65.5%), 3 Improved (10.3%)
# - Criterion C cutoff = 11.87 (weighted midpoint) -> 14 Recovered (48.3%), 8 Improved (27.6%)
# - Criterion B cutoff = 11.20 (4.80 + 2 * 3.20)  -> 14 Recovered (48.3%), 8 Improved (27.6%)
# - Why Criterion B classifies fewer clients as recovered than Criterion A:
#   Criterion A only requires moving > 2 SD away from the clinical baseline mean
#   ("no longer clearly clinical"), which produces a relatively lenient cutoff
#   (12.37) because the clinical sample has a tight SD (2.39). Criterion B
#   requires post-treatment scores to fall inside the general-population range
#   (within 2 SD of M_func, cutoff = 11.20), minimising false recovery claims
#   and classifying fewer clients as Recovered (14 vs. 19).

# --- Task 5: Evaluating single cases (N = 1) ---

# Published PHQ-9 reference parameters
m_clin  <- 19.2; sd_clin <- 4.5
m_func  <- 5.5;  sd_func <- 3.8
r_xx    <- 0.89

# Standard error of difference and Criterion C cutoff
se_diff  <- sqrt(2 * (sd_clin * sqrt(1 - r_xx))^2)
cutoff_c <- (sd_clin * m_func + sd_func * m_clin) / (sd_clin + sd_func)

single_cases <- tibble(
  id   = c("Patient 1", "Patient 2", "Patient 3"),
  pre  = c(23, 12, 15),
  post = c(13, 3, 13)
) %>%
  mutate(
    rci      = (post - pre) / se_diff,
    reliable = abs(rci) > 1.96,
    clinical = post < cutoff_c,
    status   = case_when(
      reliable & clinical  ~ "Recovered",
      reliable & !clinical ~ "Improved",
      TRUE                 ~ "Unchanged"
    )
  )

single_cases

# Interpretation of single-case results (SE_diff = 2.11, Cutoff C = 11.77):
# - Patient 1 (23 -> 13): RCI = -4.74 (reliable), post = 13 > 11.77 -> "Improved"
# - Patient 2 (12 -> 3):  RCI = -4.26 (reliable), post = 3 < 11.77  -> "Recovered"
# - Patient 3 (15 -> 13): RCI = -0.95 (not reliable), post > 11.77  -> "Unchanged"
# - Caution regarding Patient 2:
#   Patient 2's pre-treatment score (12) started virtually at/inside the
#   non-clinical range (Cutoff C = 11.77) rather than in the clinical distribution.
#   CSC assumes clients begin in the clinical population and cross the cutoff
#   during therapy, so labelling Patient 2 "Recovered" is misleading (they
#   reliably improved, but were never clearly in the clinical range at baseline).

# --- Task 6: Long-term conditions & benchmarking a "new normal" (PMP WEMWBS) ---

# Import pmp_data.csv
# Note: pmp_data.csv uses semicolons (;) as separators and commas (,) for decimals,
# so read_csv2() from readr/tidyverse reads it properly. WEMWBS columns are pre_w and post_w.
pmp_wide <- read_csv2("pmp_data.csv") %>%
  mutate(id = row_number())

# Reshape WEMWBS scores to long format
pmp_long <- pmp_wide %>%
  pivot_longer(
    cols      = c(pre_w, post_w),
    names_to  = "time",
    values_to = "wemwbs"
  )

# Run cs_combined() using published PMP trial benchmark values (better_is = "higher")
pmp_cs <- cs_combined(
  data          = pmp_long,
  id            = id,
  time          = time,
  outcome       = wemwbs,
  pre           = "pre_w",
  post          = "post_w",
  reliability   = 0.91,
  m_functional  = 51.70,
  sd_functional = 8.71,
  cutoff_type   = "c",
  better_is     = "higher"
)

summary(pmp_cs)
plot(pmp_cs)

# Interpretation and reflection (N = 77):
# - Sample descriptives: Pre WEMWBS M = 36.92 (SD = 8.14), Post M = 43.69 (SD = 8.04).
# - Criterion C cutoff = 44.06 (scores above 44.06 reach the benchmark range).
# - Classification:
#   * Recovered:    20 clients (26.0%)
#   * Improved:     14 clients (18.2%)
#   * Unchanged:    41 clients (53.2%)
#   * Deteriorated:  2 clients (2.6%)
# - Plot location: Because higher WEMWBS scores are better (better_is = "higher"),
#   the "Recovered" quadrant sits in the TOP-LEFT region of the plot (above the
#   horizontal cutoff line and above/left of the RCI corridor), opposite to the
#   GAD-7 plot where recovery sat in the bottom-right quadrant.
# - Reflection on benchmark assumptions:
#   Benchmarking against a published trial's post-treatment scores assumes that:
#   (1) our PMP clients match the trial sample in pain severity, chronicity,
#       demographics, culture, and service context,
#   (2) the trial's post-treatment distribution represents an appropriate,
#       realistic "new normal" for living well with chronic pain, and
#   (3) failing to cross a statistical cutoff in a long-term condition does not
#       necessarily indicate treatment failure (stability or adaptation may still
#       be clinically valuable).