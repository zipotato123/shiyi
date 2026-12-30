"""Local, opt-in OCR of one frame at a time. No filenames or URLs from clients."""
import io
from PIL import Image
from rapidocr import RapidOCR

def engine():
    return RapidOCR(params={'Global.use_cls':False,
        'EngineConfig.onnxruntime.intra_op_num_threads':3,
        'EngineConfig.onnxruntime.inter_op_num_threads':1})

def recognize(reader,data):
    with Image.open(io.BytesIO(data),formats=['JPEG']) as im:
        w,h=im.size
        if w>2160 or h>2160 or w*h>3400000:
            raise ValueError('Frame too large')
        result=reader(im.convert('RGB'))
    if not result.txts:return []
    lines=[]
    for box,text,score in zip(result.boxes,result.txts,result.scores):
        if score<.5:continue
        x,y=box.min(0)
        r,b=box.max(0)
        lines.append([round(float(x)*1000/w),round(float(y)*1000/h),
            round(float(r-x)*1000/w),round(float(b-y)*1000/h),text[:500],round(float(score),3)])
    return lines[:250]
