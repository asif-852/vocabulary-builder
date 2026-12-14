from .b1_o_ou import MCQS_B1
from .b2_k_gh import MCQS_B2
from .b3_ch_n import MCQS_B3
from .b4_p_m import MCQS_B4
from .b5_y_h import MCQS_B5

SOMARTHOK_MCQS: dict[str, list[dict]] = {
    **MCQS_B1,
    **MCQS_B2,
    **MCQS_B3,
    **MCQS_B4,
    **MCQS_B5,
}
