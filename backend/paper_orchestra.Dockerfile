FROM python:3.11-slim
RUN apt-get update && apt-get install -y --no-install-recommends git libgl1 libglib2.0-0 texlive-latex-extra texlive-fonts-recommended texlive-science && rm -rf /var/lib/apt/lists/*
RUN git clone https://github.com/google-research/paper-orchestra.git /opt/paper-orchestra \
    && git -C /opt/paper-orchestra checkout 93a0d18f4d099aacf786c329e274f2c50777243f \
    && pip install --no-cache-dir -r /opt/paper-orchestra/requirements.txt
WORKDIR /opt/paper-orchestra
ENV HOME=/tmp MPLCONFIGDIR=/tmp/matplotlib PYTHONDONTWRITEBYTECODE=1
ENTRYPOINT ["python", "-u", "paper_writing_cli.py"]
