from .previous_exam import PREVIOUS_EXAM_MCQS
from .b1_o_a import B1_MCQS
from .b2_i_ou import B2_MCQS
from .b3_k_gh import B3_MCQS
from .b4_ch_dh import B4_MCQS
from .b5_t_n import B5_MCQS
from .b6_p_ph import B6_MCQS
from .b7_b_m import B7_MCQS
from .b8_y_sh import B8_MCQS
from .b9_s_h import B9_MCQS

AUTHORED_MCQS: dict[str, dict] = {}
for _chunk in (
    B1_MCQS,
    B2_MCQS,
    B3_MCQS,
    B4_MCQS,
    B5_MCQS,
    B6_MCQS,
    B7_MCQS,
    B8_MCQS,
    B9_MCQS,
):
    _overlap = set(AUTHORED_MCQS) & set(_chunk)
    assert not _overlap, f"Duplicate authored word keys across buckets: {_overlap!r}"
    AUTHORED_MCQS.update(_chunk)

_prev_overlap = set(PREVIOUS_EXAM_MCQS) & set(AUTHORED_MCQS)
assert not _prev_overlap, f"Overlap between PREVIOUS_EXAM_MCQS and AUTHORED_MCQS: {_prev_overlap!r}"
