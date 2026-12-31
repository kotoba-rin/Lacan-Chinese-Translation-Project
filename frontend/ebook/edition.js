  var reader = {
    cardSelector: ".knowledge-card-links a[href]",
    afterMath: function (reflow) {
      if (window.MathJax && window.MathJax.Hub) window.MathJax.Hub.Queue(reflow);
    },
  };
