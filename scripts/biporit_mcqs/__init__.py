from .previous_exam import PREVIOUS_EXAM_MCQS
from .b1_o_a import B1_MCQS
from .b2_i_ou import B2_MCQS
from .b3_k_gh import B3_MCQS
from .b4_ch_dh import B4_MCQS
from .b5_t_n import B5_MCQS
from .b6_p_b import B6_MCQS
from .b7_bh_l import B7_MCQS
from .b8_sh_h import B8_MCQS

AUTHORED_MCQS = {}
for _bucket in (B1_MCQS, B2_MCQS, B3_MCQS, B4_MCQS, B5_MCQS, B6_MCQS, B7_MCQS, B8_MCQS):
    _dup = set(AUTHORED_MCQS) & set(_bucket)
    assert not _dup, f"Duplicate keys across authored buckets: {sorted(_dup)[:5]}"
    AUTHORED_MCQS.update(_bucket)

_overlap = set(AUTHORED_MCQS) & set(PREVIOUS_EXAM_MCQS)
assert not _overlap, f"Overlap between authored and previous-exam MCQs: {sorted(_overlap)[:5]}"

__all__ = ["PREVIOUS_EXAM_MCQS", "AUTHORED_MCQS"]
