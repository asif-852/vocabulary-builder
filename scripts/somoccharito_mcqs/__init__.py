from .b1_shorborno import B1_MCQS
from .b2_k_jh import B2_MCQS
from .b3_t_n import B3_MCQS
from .b4_p_m import B4_MCQS
from .b5_y_h import B5_MCQS

AUTHORED_MCQS: dict[tuple[str, str], dict] = {}
for _chunk in (B1_MCQS, B2_MCQS, B3_MCQS, B4_MCQS, B5_MCQS):
    _overlap = set(AUTHORED_MCQS) & set(_chunk)
    assert not _overlap, f"Duplicate authored pair keys across buckets: {_overlap!r}"
    AUTHORED_MCQS.update(_chunk)
